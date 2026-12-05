export const isAdminPath = (path: string) => /^\/admin\/?$/.test(path);

export const clearAdminPath = () => {
    if (typeof window === 'undefined' || !isAdminPath(window.location.pathname)) return;
    window.history.replaceState(window.history.state, '', '/');
};
