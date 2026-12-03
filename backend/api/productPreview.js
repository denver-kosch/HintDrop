import { Resolver } from 'node:dns/promises';
import { request } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { parse } from 'parse5';
import { ApiError } from '../functions.js';

const MAX_HTML_BYTES = 768 * 1024;
const LOOKUP_TIMEOUT_MS = 6000;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const restricted = new BlockList();

// Conservative: only connect to public IPv4, never to special-use or local ranges.
for (const [base, bits] of [
	['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
	['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
	['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
	['203.0.113.0', 24], ['224.0.0.0', 3],
]) restricted.addSubnet(base, bits, 'ipv4');

export function publicProductUrl(raw, parent) {
	if (typeof raw !== 'string' || raw.length > 2048 || /[\s\\\u0000-\u001f\u007f]/u.test(raw)) throw new Error('Invalid URL');
	const url = new URL(raw, parent);
	const host = url.hostname.replace(/\.$/, '').toLowerCase();
	if (url.protocol !== 'https:' || url.port || url.username || url.password
		|| !host.includes('.') || isIP(host) || /(^|\.)(localhost|local|internal|home|lan|test|invalid|example|onion)$/.test(host)) {
		throw new Error('Only public HTTPS pages are supported');
	}
	url.hostname = host;
	url.hash = '';
	return url;
}

export const publicAddress = address => isIP(address) === 4 && !restricted.check(address, 'ipv4');

async function resolveAddress(host, signal) {
	signal.throwIfAborted();
	const resolver = new Resolver({ timeout: 2000, tries: 1 });
	const abort = () => resolver.cancel();
	signal.addEventListener('abort', abort, { once: true });
	try {
		const addresses = await resolver.resolve4(host);
		if (!addresses.length || !addresses.every(publicAddress)) throw new Error('Unsupported domain');
		return addresses[0];
	} finally {
		signal.removeEventListener('abort', abort);
	}
}

function requestPage(url, address, signal) {
	return new Promise((resolve, reject) => {
		// Pin the checked address, but keep the merchant hostname for certificate validation and Host.
		const req = request(url, {
			agent: false, family: 4, signal, rejectUnauthorized: true,
			lookup: (_host, options, callback) => options.all
				? callback(null, [{ address, family: 4 }])
				: callback(null, address, 4),
			headers: { Accept: 'text/html, application/xhtml+xml', 'Accept-Encoding': 'identity', 'User-Agent': 'HintDrop/1.0 (product metadata)' },
		}, response => {
			if (REDIRECTS.has(response.statusCode) && response.headers.location) {
				resolve({ redirect: response.headers.location });
				response.destroy();
				return;
			}
			const contentType = response.headers['content-type'] ?? '';
			const encoding = response.headers['content-encoding'];
			if (response.statusCode !== 200 || !/^(text\/html|application\/xhtml\+xml)(?:[;\s]|$)/i.test(contentType)
				|| (encoding && encoding !== 'identity')) {
				reject(new Error('Unsupported response'));
				response.destroy();
				return;
			}
			const chunks = [];
			let size = 0;
			response.on('error', reject);
			response.on('aborted', () => reject(new Error('Incomplete response')));
			response.on('data', chunk => {
				const keep = chunk.subarray(0, MAX_HTML_BYTES - size);
				chunks.push(keep);
				size += keep.length;
				if (size >= MAX_HTML_BYTES) {
					resolve({ html: Buffer.concat(chunks, size).toString('utf8') });
					response.destroy();
				}
			});
			response.on('end', () => resolve({ html: Buffer.concat(chunks, size).toString('utf8') }));
		});
		req.on('error', reject);
		req.end();
	});
}

const cleanName = name => typeof name === 'string'
	? name.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, 255)
	: '';
const meaningfulName = name => {
	const value = cleanName(name);
	return /^(?:access denied|just a moment|robot check|captcha|verify (?:you|that)|attention required|forbidden|page not found)\b/i.test(value)
		? '' : value;
};
const dollars = (price, currency) => {
	if (typeof currency !== 'string' || currency.toUpperCase().trim() !== 'USD') return;
	if (typeof price !== 'number' && typeof price !== 'string') return;
	const raw = String(price).trim();
	if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(raw)) return;
	return Number(raw).toFixed(2);
};
const isProduct = entry => [entry?.['@type']].flat().some(type => typeof type === 'string' && /(?:^|[\/:#])Product$/i.test(type));

const hasClass = (node, key) => node.attrs?.some(attr => attr.name === 'class' && attr.value.split(/\s+/).includes(key));
const amazonPriceSections = new Set(['corePrice_feature_div', 'corePriceDisplay_desktop_feature_div']);

function amazonOfferPrice(node) {
	if (node.tagName !== 'span' || !hasClass(node, 'a-offscreen')) return;
	let currentOffer = false;
	let priceSection = false;
	for (let parent = node.parentNode; parent; parent = parent.parentNode) {
		if (hasClass(parent, 'a-text-price') || hasClass(parent, 'basisPrice')) return;
		if (hasClass(parent, 'apex-pricetopay-value') || hasClass(parent, 'priceToPay')) currentOffer = true;
		if (parent.attrs?.some(attr => attr.name === 'id' && amazonPriceSections.has(attr.value))) {
			priceSection = true;
			break;
		}
	}
	if (!currentOffer || !priceSection) return;
	const text = node.childNodes.map(child => child.value ?? '').join('').trim();
	const match = /^(?:US)?\$\s*((?:\d{1,3}(?:,\d{3})+|\d{1,8})\.\d{2})$/.exec(text);
	return match ? dollars(match[1].replaceAll(',', ''), 'USD') : undefined;
}

function offerDollars(offer) {
	if (!offer || offer.lowPrice !== undefined || offer.highPrice !== undefined) return;
	if (offer.price != null) return dollars(offer.price, offer.priceCurrency);
	const active = [offer.priceSpecification].flat().filter(spec => spec && !spec.priceType && !spec.validForMemberTier
		&& !spec.billingDuration && !spec.billingIncrement && !spec.referenceQuantity);
	const prices = new Set(active.map(spec => dollars(spec.price, spec.priceCurrency ?? offer.priceCurrency)));
	return prices.size === 1 ? prices.values().next().value : undefined;
}

function readJsonLdProducts(script) {
	const products = [];
	try {
		const json = script.childNodes.map(child => child.value ?? '').join('');
		const pending = [JSON.parse(json)];
		let visited = 0;
		while (pending.length && visited++ < 1000) {
			const entry = pending.pop();
			if (!entry || typeof entry !== 'object') continue;
			if (isProduct(entry)) {
				products.push(entry);
				continue;
			}
			const children = Array.isArray(entry) ? entry : Object.values(entry);
			for (let i = Math.min(children.length, 250) - 1; i >= 0; i--) {
				if (children[i] && typeof children[i] === 'object') pending.push(children[i]);
			}
		}
	} catch {
		// Some stores send invalid JSON-LD; the HTML metadata may still be useful.
	}
	return products;
}

export function readProductDetails(html, pageUrl) {
	const tree = parse(html);
	const nodes = [tree];
	const meta = new Map();
	const products = [];
	const isAmazonProduct = ['www.amazon.com', 'amazon.com'].includes(pageUrl?.hostname)
		&& /^\/(?:gp\/product|dp)\/[A-Z0-9]{10}(?:\/|$)/i.test(pageUrl.pathname);
	const amazonPrices = new Set();
	let amazonTitle;
	let pageTitle;
	let jsonScripts = 0;
	for (let node; (node = nodes.pop());) {
		if (isAmazonProduct) {
			if (node.tagName === 'form' && node.attrs.some(({ name, value }) =>
				name === 'action' && /\/validateCaptcha(?:[?#]|$)/i.test(value))) {
				return { amazonBlocked: true };
			}
			if (!amazonTitle && node.attrs?.some(({ name, value }) => name === 'id' && value === 'productTitle')) {
				amazonTitle = node.childNodes.map(child => child.value ?? '').join('');
			}
			const amazonPrice = amazonOfferPrice(node);
			if (amazonPrice !== undefined) amazonPrices.add(amazonPrice);
		}
		if (node.tagName === 'meta') {
			const fields = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
			const key = (fields.property || fields.name || fields.itemprop || '').toLowerCase();
			if (key && fields.content && !meta.has(key)) meta.set(key, fields.content);
		}
		if (node.tagName === 'title' && !pageTitle) pageTitle = node.childNodes.map(child => child.value ?? '').join('');
		if (node.tagName === 'script' && jsonScripts < 32 && node.attrs.some(({ name, value }) => name === 'type' && value.toLowerCase() === 'application/ld+json')) {
			jsonScripts++;
			products.push(...readJsonLdProducts(node));
		}
		if (node.childNodes) for (let i = node.childNodes.length - 1; i >= 0; i--) nodes.push(node.childNodes[i]);
	}

	const product = products.length === 1 ? products[0] : undefined;
	const title = meaningfulName(amazonTitle) || meaningfulName(product?.name) || meaningfulName(meta.get('og:title')) || meaningfulName(pageTitle);
	if (isAmazonProduct && /^Amazon\.com[.!]?$/i.test(title)) return { amazonBlocked: true };
	if (!title) return {};
	const offers = [product?.offers].flat().filter(Boolean);
	const prices = new Set(offers.map(offerDollars));
	const structuredPrice = prices.size === 1 ? prices.values().next().value : undefined;
	const hasVariants = offers.length > 1 || offers.some(offer => offer.lowPrice !== undefined || offer.highPrice !== undefined);
	const metaPrice = !hasVariants && products.length <= 1
		? dollars(meta.get('product:price:amount') ?? meta.get('og:price:amount'),
			meta.get('product:price:currency') ?? meta.get('og:price:currency'))
		: undefined;
	const amazonPrice = amazonPrices.size === 1 ? amazonPrices.values().next().value : undefined;
	const price = structuredPrice ?? metaPrice ?? amazonPrice;
	return { title, ...(price !== undefined ? { price } : {}) };
}

export async function fetchProductDetails(input) {
	let url = publicProductUrl(input);
	const signal = AbortSignal.timeout(LOOKUP_TIMEOUT_MS);
	for (let hops = 0; hops <= 3; hops++) {
		const address = await resolveAddress(url.hostname, signal);
		const response = await requestPage(url, address, signal);
		if (!response.redirect) return readProductDetails(response.html, url);
		url = publicProductUrl(response.redirect, url);
	}
	return {};
}

const windows = new Map();
let inFlight = 0;
export async function previewProductLink(req, res) {
	let url;
	try { url = publicProductUrl(req.body?.url); }
	catch { throw new ApiError(400, 'Use a public HTTPS product link for lookup.'); }

	const now = Date.now();
	for (const [id, entry] of windows) if (entry.until <= now) windows.delete(id);
	const key = req.user.id;
	const entry = windows.get(key) ?? { until: now + 60000, count: 0 };
	if (entry.count >= 8 || inFlight >= 6 || (!windows.has(key) && windows.size >= 1000)) {
		throw new ApiError(429, 'Too many lookups. Try again in a minute.');
	}
	windows.set(key, entry);
	entry.count++;
	inFlight++;
	res.set('Cache-Control', 'private, no-store');
	try {
		const details = await fetchProductDetails(url.href);
		return { status: 200, content: { details } };
	} catch {
		return { status: 200, content: { details: {} } };
	} finally {
		inFlight--;
	}
}
