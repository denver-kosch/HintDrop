import assert from 'node:assert/strict';
import test from 'node:test';
import { readProductDetails } from '../api/productPreview.js';

const amazonLink = new URL('https://www.amazon.com/gp/product/B0G13PWLCF/ref=ox_sc_saved_image_1?smid=A15QQNRE28MBSK&th=1');

test('reads the name and current price from an Amazon product page', () => {
	const html = `<title>Syrinx LED Monitor Light Bar - Amazon.com</title>
		<span id="productTitle">Syrinx LED Monitor Light Bar</span>
		<div id="corePrice_feature_div">
			<span class="a-price a-text-price"><span class="a-offscreen">$39.99</span></span>
			<span class="a-price apex-pricetopay-value"><span class="a-offscreen">$29.99</span></span>
		</div>
		<span class="a-offscreen">$7.50</span>`;
	assert.deepEqual(readProductDetails(html, amazonLink), { title: 'Syrinx LED Monitor Light Bar', price: '29.99' });
});

test('does not use the Amazon robot-check page as a gift name', () => {
	const html = `<title>Amazon.com</title>
		<form action="/errors/validateCaptcha"><button>Continue shopping</button></form>`;
	assert.deepEqual(readProductDetails(html, amazonLink), { amazonBlocked: true });
	assert.deepEqual(readProductDetails('<title>Amazon.com</title>', amazonLink), { amazonBlocked: true });
	assert.deepEqual(readProductDetails(html.replace('Amazon.com', 'Continue shopping'), amazonLink), { amazonBlocked: true });
});

test('still reads standard product metadata from other stores', () => {
	const html = `<meta property="og:title" content="Desk Lamp">
		<meta property="product:price:amount" content="18.50">
		<meta property="product:price:currency" content="USD">`;
	assert.deepEqual(readProductDetails(html, new URL('https://store.example/products/desk-lamp')), {
		title: 'Desk Lamp', price: '18.50',
	});
});
