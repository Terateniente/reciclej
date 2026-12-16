const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Allow bundling YOLO11n LiteRT / TFLite models from assets/models/
config.resolver.assetExts.push('tflite');

module.exports = config;
