import express from 'express';
import { confirmAdultList } from './api/adultLists.js';
import { reportList, getReportUpdates, dismissReportUpdate } from './api/listReports.js';
import { getListAppeal, submitListAppeal, getAppealUpdates, dismissAppealUpdate } from './api/listAppeals.js';
import { leaveList, listBlockedUsers, blockUser, unblockUser } from './api/sharingSafety.js';
import { submitFeedback } from './api/feedback.js';
import { mountAdminRoutes } from './api/admin.js';
import { mountSelfDeletionRoutes } from './api/selfDeletion.js';
import { servePhonePreview } from './phonePreview.js';
import { createServer } from 'http';
import { getRemovalNotices, dismissRemovalNotice } from './api/removalNotices.js';
import { cleanDeletedPhotos } from './deletedPhotos.js';
import { User, connectDB, closeDB } from './models.js';
import { verifyMountedImageStorage } from './imageStorage.js';
import cors from 'cors';
import multer from 'multer';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { ApiError, asyncHandler, handleError } from './functions.js';
import { register, login, requireAuth } from './api/authentication.js';
import { SERVER_HOST, SERVER_PORT, USE_SUPABASE_AUTH } from './config.js';
import { readSupabaseProfile, createSupabaseProfile } from './api/supabaseAuth.js';
import { profilePhotoDirectory } from './giftPhotos.js';
import { createList, addToList } from './api/create.js';
import { getListRequests, respondToListRequest, sendListRequest, setListRequestsEnabled } from './api/listRequests.js';
import { getLists, getList, getProfileInfo, checkKey, getGift, getGiftPhoto, findUsers, getListMembers, getReservedGifts } from './api/read.js';
import { updateList, setListPin, updateGift, updateUser, updateProfilePic, updateUserPassword, reserveGift, unreserveGift, setGiftPurchased } from './api/update.js';
import { deleteList, deleteGift, deleteUser, revokeListAccess } from './api/delete.js';
import { previewProductLink } from './api/productPreview.js';
import { getListInvites, createListInvite, revokeListInvite, acceptListInvite } from './api/listInvites.js';


const app = express();
app.disable('x-powered-by');
app.get('/healthz', (_req, res) => res.set('Cache-Control', 'no-store').json({ status: 'ok' }));
const upload = multer({ storage: multer.memoryStorage() });
const giftPhotoUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 12 * 1024 * 1024, fields: 1, fieldSize: 64 * 1024 },
}).single('image');

const readGiftUpload = (req, res, next) => giftPhotoUpload(req, res, error => {
    if (!error) return next();
    const tooLarge = error.code === 'LIMIT_FILE_SIZE';
    handleError(new ApiError(tooLarge ? 413 : 400, tooLarge ? 'Choose a photo under 12 MB.' : 'Invalid gift photo upload.'), res);
});
const __dirname = dirname(fileURLToPath(import.meta.url));

app.use(express.json(), cors(), express.urlencoded({ extended: true }));
app.get('/images/profilePic/placeholder.png', (_req, res) => res.sendFile(join(__dirname, 'public/images/profilePic/placeholder.png')));
app.use('/images/profilePic', async (req, res, next) => {
    if (!USE_SUPABASE_AUTH) return next();
    // Deleted profiles must not serve a photo while disk cleanup is pending.
    const id = /^\/([1-9]\d{0,9})\.png$/.exec(req.path)?.[1];
    if (!id || Number(id) > 2147483647) return res.sendStatus(404);
    try {
        if (!await User.count({ where: { id, has_pfp: true } })) return res.sendStatus(404);
        res.set('Cache-Control', 'no-store');
        next();
    } catch {
        res.sendStatus(503);
    }
}, express.static(fileURLToPath(profilePhotoDirectory)));
const server = createServer(app);
const phonePreviewDir = USE_SUPABASE_AUTH ? process.env.HINTDROP_PHONE_PREVIEW_DIR : undefined;
const devLoopback = USE_SUPABASE_AUTH && process.env.HINTDROP_DEV_LOOPBACK === '1' && SERVER_HOST !== '127.0.0.1';

app.use((req, res, next) => {
    console.log(`[${new Date().toLocaleString()}] ${req.method} ${req.path}`);
    next();
});

(async () => {
		try {
            if (process.env.HINTDROP_REQUIRE_IMAGE_MOUNT === '1') {
                if (!USE_SUPABASE_AUTH || process.env.DB_SYNC !== 'false' || !process.env.DB_SSL_CA_FILE
                    || !process.env.DB_HOST || !process.env.DB_USER || !process.env.DB_PASS || !process.env.DB_NAME) {
                    throw new Error('The backend container requires Supabase, database TLS, and DB_SYNC=false.');
                }
                await verifyMountedImageStorage(process.env.HINTDROP_IMAGE_ROOT);
            }
			await connectDB();
            if (USE_SUPABASE_AUTH && process.env.SUPABASE_ACCOUNT_DELETE_KEY?.startsWith('sb_secret_')) {
                const sweep = () => cleanDeletedPhotos().catch(() => console.warn('Could not process deleted photos.'));
                void sweep();
                setInterval(sweep, 60_000).unref();
            }
			server.listen(SERVER_PORT, SERVER_HOST, () => {console.log(`Server running on http://${SERVER_HOST}:${SERVER_PORT}`)});
            if (devLoopback) {
                const localServer = createServer(app);
                localServer.on('error', error => console.warn('Dev API could not listen on localhost:', error.message));
                localServer.listen(SERVER_PORT, '127.0.0.1');
            }
		} catch (error) {
			console.error('Backend startup failed:', error.message);
			await closeDB().catch(() => {});
			process.exitCode = 1;
		}
})();

// Authentication routes
if (USE_SUPABASE_AUTH) {
	app.get('/auth/profile', asyncHandler(readSupabaseProfile));
	app.post('/auth/profile', asyncHandler(createSupabaseProfile));
    app.get('/users/me/removed-lists', requireAuth, asyncHandler(getRemovalNotices));
    app.delete('/users/me/removed-lists/:id', requireAuth, asyncHandler(dismissRemovalNotice));
    app.get('/users/me/report-updates', requireAuth, asyncHandler((req, res) => getReportUpdates(req, res)));
    app.delete('/users/me/report-updates/:id', requireAuth, asyncHandler((req, res) => dismissReportUpdate(req, res)));
    app.get('/users/me/appeal-updates', requireAuth, asyncHandler(getAppealUpdates));
    app.delete('/users/me/appeal-updates/:id', requireAuth, asyncHandler(dismissAppealUpdate));
} else {
	app.post('/auth/register', asyncHandler(register));
	app.post('/auth/login', asyncHandler(login));
}

// User routes
app.post('/feedback', requireAuth, asyncHandler((req, res) => submitFeedback(req, res)));
app.get('/users/me', requireAuth, asyncHandler(getProfileInfo));

app.get('/users/find', requireAuth, asyncHandler(findUsers));

app.patch('/users/me', requireAuth, asyncHandler(updateUser));

if (!USE_SUPABASE_AUTH) {
	app.delete('/users/me', requireAuth, asyncHandler(deleteUser));
	app.patch('/users/me/password', requireAuth, asyncHandler(updateUserPassword));
}

app.patch('/users/me/profile-picture', requireAuth, upload.single('image'), asyncHandler(updateProfilePic));

app.post('/users/check-keys', asyncHandler(checkKey));

// List routes
app.get('/lists', requireAuth, asyncHandler(getLists));

app.post('/lists', requireAuth, asyncHandler(createList));

app.get('/lists/:listId', requireAuth, asyncHandler(getList));
if (USE_SUPABASE_AUTH) {
    app.post('/lists/:listId/report', requireAuth, asyncHandler((req, res) => reportList(req, res)));
    app.get('/lists/:listId/appeal', requireAuth, asyncHandler(getListAppeal));
    app.post('/lists/:listId/appeal', requireAuth, asyncHandler((req, res) => submitListAppeal(req, res)));
}
app.delete('/lists/:listId/membership', requireAuth, asyncHandler((req, res) => leaveList(req, res)));
app.post('/lists/:listId/confirm-adult', requireAuth, asyncHandler(confirmAdultList));

app.patch('/lists/:listId', requireAuth, asyncHandler(updateList));
app.patch('/lists/:listId/pin', requireAuth, asyncHandler(setListPin));

app.delete('/lists/:listId', requireAuth, asyncHandler(deleteList));

app.post('/lists/:listId/gifts', requireAuth, upload.single('image'), asyncHandler(addToList));

app.get('/users/me/blocked', requireAuth, asyncHandler((req, res) => listBlockedUsers(req, res)));
app.post('/users/me/blocked', requireAuth, asyncHandler((req, res) => blockUser(req, res)));
app.delete('/users/me/blocked/:userId', requireAuth, asyncHandler((req, res) => unblockUser(req, res)));
app.get('/users/me/list-requests', requireAuth, asyncHandler(getListRequests));
app.patch('/users/me/list-requests', requireAuth, asyncHandler(setListRequestsEnabled));
app.patch('/users/me/list-requests/:id', requireAuth, asyncHandler(respondToListRequest));
app.post('/lists/:listId/share-requests', requireAuth, asyncHandler(sendListRequest));
app.post('/lists/:listId/share', requireAuth, asyncHandler(() => {
    throw new ApiError(409, 'Update HintDrop to send a list request.');
}));
app.get('/lists/:listId/invites', requireAuth, asyncHandler(getListInvites));
app.post('/lists/:listId/invites', requireAuth, asyncHandler(createListInvite));
app.delete('/lists/:listId/invites/:inviteId', requireAuth, asyncHandler(revokeListInvite));
app.post('/invites/accept', requireAuth, asyncHandler(acceptListInvite));
app.get('/lists/:listId/members', requireAuth, asyncHandler(getListMembers));
app.delete('/lists/:listId/members/:membershipId', requireAuth, asyncHandler(revokeListAccess));

// Gift routes
app.post('/gifts/preview', requireAuth, asyncHandler(previewProductLink));
app.get('/gifts/reservations', requireAuth, asyncHandler(getReservedGifts));
app.get('/gifts/:giftId', requireAuth, asyncHandler(getGift));
app.get('/gifts/:giftId/photo', requireAuth, asyncHandler(getGiftPhoto));

app.patch('/gifts/:giftId', requireAuth, readGiftUpload, asyncHandler(updateGift));

app.delete('/gifts/:giftId', requireAuth, asyncHandler(deleteGift));

app.patch('/gifts/:giftId/reserve', requireAuth, asyncHandler(reserveGift));

app.patch('/gifts/:giftId/unreserve', requireAuth, asyncHandler(unreserveGift));
app.patch('/gifts/:giftId/purchase', requireAuth, asyncHandler(setGiftPurchased));

if (USE_SUPABASE_AUTH) mountSelfDeletionRoutes(app, {
    requireAuth, enabled: process.env.HINTDROP_SELF_DELETION === 'true',
    superadminId: process.env.HINTDROP_SUPERADMIN_AUTH_ID,
    deleteKey: process.env.SUPABASE_ACCOUNT_DELETE_KEY,
});

// Dashboard endpoints are off unless the Supabase backend has a configured owner.
if (USE_SUPABASE_AUTH) mountAdminRoutes(app, {
    superadminId: process.env.HINTDROP_SUPERADMIN_AUTH_ID,
    deleteKey: process.env.SUPABASE_ACCOUNT_DELETE_KEY,
});

// Exported web preview only. Do not serve the checkout or Metro over Tailscale.
if (phonePreviewDir && (SERVER_HOST === '127.0.0.1' || devLoopback)) {
    const preview = express.Router();
    servePhonePreview(preview, phonePreviewDir);
    app.use((req, res, next) => req.socket.localAddress === '127.0.0.1' ? preview(req, res, next) : next());
}

app.use((error, _req, res, next) => {
    if (res.headersSent || !(error instanceof ApiError)) return next(error);
    handleError(error, res);
});
