import { SERVER_HOST, SERVER_PORT } from "./config.js";

export class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = 'ApiError';
  }
};

const sendJsonResponse = (res, status, content = {}) => {
    content.success = (status >= 200 && status < 300) ? true : false;
    res.status(status).json(content);
};

export const handleError = (error, res) => {
  if (error instanceof ApiError) sendJsonResponse(res, error.status, { error: error.message, ...(error.code ? { code: error.code } : {}) });
  else sendJsonResponse(res, 500, { error: 'Internal Server Error' });
};

export const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next))
  .then((result) => {
      if (!result) return;
      const { status, content = {} } = result;
      sendJsonResponse(res, status, content);
    })
  .catch(error => handleError(error, res));


export const profilePhotoFor = ({ id, has_pfp, pfp_version }) => has_pfp
    ? makeBackendUrl(`/images/profilePic/${id}.png?v=${pfp_version}`)
    : null;

export const makeBackendUrl = (path) => {
    const file = path.startsWith('/') ? path : '/' + path;
    return process.env.NODE_ENV === 'production' || process.env.HINTDROP_PHONE_PREVIEW_DIR || process.env.HINTDROP_PHONE_API_URL || process.env.HINTDROP_DEV_LOOPBACK === '1' ? file : `http://${SERVER_HOST}:${SERVER_PORT}${file}`;
};