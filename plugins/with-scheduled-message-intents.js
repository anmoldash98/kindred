const fs = require('fs');
const path = require('path');
const { IOSConfig, withDangerousMod, withXcodeProject } = require('@expo/config-plugins');

const INTENT_FILE_NAME = 'KindredScheduledMessageIntents.swift';
const SOURCE_FILE_PATH = path.join(__dirname, 'ios', INTENT_FILE_NAME);

function withScheduledMessageIntents(config) {
  config = withDangerousMod(config, [
    'ios',
    async (modConfig) => {
      const projectName = modConfig.modRequest.projectName;
      const targetDir = path.join(modConfig.modRequest.platformProjectRoot, projectName);
      const destinationPath = path.join(targetDir, INTENT_FILE_NAME);
      fs.mkdirSync(targetDir, { recursive: true });
      fs.copyFileSync(SOURCE_FILE_PATH, destinationPath);
      return modConfig;
    },
  ]);

  config = withXcodeProject(config, (modConfig) => {
    const project = modConfig.modResults;
    const projectName = modConfig.modRequest.projectName;
    const relativePath = path.join(projectName, INTENT_FILE_NAME);

    if (!project.hasFile(relativePath)) {
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        filepath: relativePath,
        groupName: projectName,
        project,
      });
    }

    return modConfig;
  });

  return config;
}

module.exports = withScheduledMessageIntents;
