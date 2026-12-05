const { testflightConfig } = require('./scripts/testflightConfig.cjs');

module.exports = ({ config }) => {
    if (process.env.HINTDROP_BUILD_CHANNEL !== 'testflight') return config;

    testflightConfig(process.env);
    return { ...config, scheme: 'com.dkosch.hintdrop' };
};
