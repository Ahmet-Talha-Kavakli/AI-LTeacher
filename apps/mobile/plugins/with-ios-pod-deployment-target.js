const { withPodfile } = require("expo/config-plugins");

// Xcode 26 refuses deployment targets below iOS 15, but CocoaPods still stamps
// resource-bundle targets (RevenueCat, SDWebImage, ...) with their podspec
// minimum (9.0 / 13.0). Raise anything below the app minimum inside post_install.
const MARKER = "# with-ios-pod-deployment-target";
const ANCHOR = "  post_install do |installer|";
const HOOK = `${ANCHOR}
    ${MARKER}
    min_ios = podfile_properties['ios.deploymentTarget'] || '15.1'
    installer.pods_project.targets.each do |t|
      t.build_configurations.each do |c|
        v = c.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        c.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = min_ios if v && v.to_f < min_ios.to_f
      end
    end`;

module.exports = function withIosPodDeploymentTarget(config) {
  return withPodfile(config, (cfg) => {
    const { contents } = cfg.modResults;
    if (contents.includes(MARKER)) return cfg;
    if (!contents.includes(ANCHOR)) {
      throw new Error("with-ios-pod-deployment-target: post_install block not found in Podfile template");
    }
    cfg.modResults.contents = contents.replace(ANCHOR, HOOK);
    return cfg;
  });
};
