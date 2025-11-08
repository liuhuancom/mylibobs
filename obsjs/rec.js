const osn = require("obs-studio-node");
const os = require("os");
const path = require("path");
const { Subject } = require('rxjs');
const { first } = require('rxjs/operators');
// console.log('obs',obs)


function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}


function shutdown() {
  // if (!obsInitialized) {
  //   console.debug('OBS is already shut down!');
  //   return false;
  // }

  console.debug('Shutting down OBS...');

  try {
    osn.NodeObs.OBS_service_removeCallback();
    osn.NodeObs.IPC.disconnect();
    // obsInitialized = false;
  } catch(e) {
    throw Error('Exception when shutting down OBS process' + e);
  }

  console.debug('OBS shutdown successfully');

  return true;
}


const signals = new Subject();

function getNextSignalInfo() {
  return new Promise((resolve, reject) => {
    signals.pipe(first()).subscribe(signalInfo => resolve(signalInfo));
    setTimeout(() => reject('Output signal timeout'), 20000);
  });
}

function initOBS() {
    console.debug("Initializing OBS...");
    // osn.NodeObs.IPC.host(`obs-studio-node-example-1`);

    const hostResult = osn.NodeObs.IPC.host(`obs-studio-node-example-1${new Date().getTime()}`);

    // console.log("Failed to host IPC:", hostResult);

    // osn.NodeObs.SetWorkingDirectory(
    //     fixPathWhenPackaged(
    //         path.join(__dirname, "node_modules", "obs-studio-node")
    //     )
    // );
    osn.NodeObs.SetWorkingDirectory(
        path.join(__dirname, "../node_modules", "obs-studio-node")
    );

    const obsDataPath = path.join(__dirname, "osn-data");
    // const obsDataPath = fixPathWhenPackaged(path.join(__dirname, "osn-data")); // OBS Studio configs and logs
    // Arguments: locale, path to directory where configuration and logs will be stored, your application version
    const initResult = osn.NodeObs.OBS_API_initAPI(
        "en-US",
        obsDataPath,
        "1.0.0"
    );

    if (initResult !== 0) {
        const errorReasons = {
            "-2": "DirectX could not be found on your system. Please install the latest version of DirectX for your machine here <https://www.microsoft.com/en-us/download/details.aspx?id=35?> and try again.",
            "-5": "Failed to initialize OBS. Your video drivers may be out of date, or Streamlabs OBS may not be supported on your system.",
        };

        const errorMessage =
            errorReasons[initResult.toString()] ||
            `An unknown error #${initResult} was encountered while initializing OBS.`;

        console.error("OBS init failure", errorMessage);

        shutdown();

        throw Error(errorMessage);
    }

    osn.NodeObs.OBS_service_connectOutputSignals((signalInfo) => {
        signals.next(signalInfo);
    });

    console.debug("OBS initialized");
}

function setSetting(category, parameter, value) {
    let oldValue;

    // Getting settings container
    const settings = osn.NodeObs.OBS_settings_getSettings(category).data;

    console.log("settings", settings);

      settings.forEach(subCategory => {
        subCategory.parameters.forEach(param => {
          if (param.name === parameter) {
            oldValue = param.currentValue;
            param.currentValue = value;
          }
        });
      });

    // Saving updated settings container
      if (value != oldValue) {
        osn.NodeObs.OBS_settings_saveSettings(category, settings);
      }
}

function getAudioDevices(type, subtype) {
    console.log("dddd");
    const dummyDevice = osn.InputFactory.create(type, subtype, {
        device_id: "does_not_exist",
    });
    const devices = dummyDevice.properties
        .get("device_id")
        .details.items.map(({ name, value }) => {
            return { device_id: value, name };
        });
    dummyDevice.release();
    return devices;
}

// const devices = getAudioDevices(
//     "wasapi_output_capture",
//     "desktop-audio"
// ).forEach((metadata) => {
//     if (metadata.device_id === "default") return;
//     const source = osn.InputFactory.create(
//         "wasapi_output_capture",
//         "desktop-audio",
//         { device_id: metadata.device_id }
//     );
//     setSetting("Output", `Track${currentTrack}Name`, metadata.name);
//     source.audioMixers = 1 | (1 << (currentTrack - 1)); // Bit mask to output to only tracks 1 and current track
//     osn.Global.setOutputSource(currentTrack, source);
//     currentTrack++;
// });

// const devices = getAudioDevices("wasapi_output_capture", "desktop-audio");
// console.log("devices", devices);

async function start() {
    //   if (!obsInitialized) initialize();

    let signalInfo;

    console.debug("Starting recording...");
    osn.NodeObs.OBS_service_startRecording();

    osn.NodeObs.OBS_service_startStreaming();

    //   console.debug('Started?');
      signalInfo = await getNextSignalInfo();

      if (signalInfo.signal === 'Stop') {
        throw Error(signalInfo.error);
      }

    //   console.debug('Started signalInfo.type:', signalInfo.type, '(expected: "recording")');
    //   console.debug('Started signalInfo.signal:', signalInfo.signal, '(expected: "start")');
    //   console.debug('Started!');
}

async function stop() {
    let signalInfo;

    console.debug("Stopping recording...");
    osn.NodeObs.OBS_service_stopRecording();
    osn.NodeObs.OBS_service_stopStreaming(false);
    //   console.debug('Stopped?');

      signalInfo = await getNextSignalInfo();

      console.debug('On stop signalInfo.type:', signalInfo.type, '(expected: "recording")');
      console.debug('On stop signalInfo.signal:', signalInfo.signal, '(expected: "stopping")');

      signalInfo = await getNextSignalInfo();

      console.debug('After stop signalInfo.type:', signalInfo.type, '(expected: "recording")');
      console.debug('After stop signalInfo.signal:', signalInfo.signal, '(expected: "stop")');

    //   console.debug('Stopped!');
}

function setupRecording() {
    // 创建场景
    const scene = osn.SceneFactory.create('main-scene');

    // 创建音频源
    const audioSource = osn.InputFactory.create('wasapi_output_capture', 'desktop-audio');
    
    // 将音频源添加到场景
    const sceneItem = scene.add(audioSource);

    // 设置输出
    osn.Global.setOutputSource(1, scene);

    // 设置录制输出
    // const settings = {
    //     mode: 'Simple',
    //     outputType: 'Standard',
    //     path: path.join(__dirname, 'videos'),
    //     format: 'mp3',
    //     // 音频设置
    //     tracks: 1,
    //     trackIndex: 1,
    //     useStreamEncoder: false
    // };

    // 应用录制设置
    // osn.NodeObs.OBS_settings_saveSettings('Output', settings);
}

function main() {
    console.log("dddd");
}

initOBS();

console.log("initOBS");

// setSetting("Output", "RecordingFormat", "mp4");
setSetting("Audio", "RecordingFormat", "mp4");
// setSetting("Audio", "RecordingFormat", "avi");
    // setSetting('Output', 'Mode', 'Advanced');
// setSetting('Output', 'RecFormat', 'mp3');
setSetting("Output", "FilePath", path.join(__dirname, "videos"));
// setSetting("Output", "RecQuality", 'Lossless');


console.log('DefaultPluginPath', osn.DefaultPluginPath);


  // setSetting('Output', 'Mode', 'Advanced');
  // setSetting('Output', 'RecFormat', 'mp3');
  // setSetting('Output', 'RecFilePath', path.join(__dirname, 'videos'));
  // setSetting('Output', 'RecTracks', 1);
  // setSetting('Output', 'RecEncoder', 'ffmpeg_aac');

// const outputSettings = {
//     mode: 'Simple',
//     Recording: {
//         RecFilePath: path.join(__dirname, 'videos'),
//         RecFormat: 'mp4',
//         RecTracks: 1,
//         RecEncoder: 'x264'
//     }
// };

// osn.NodeObs.OBS_settings_saveSettings('Output', outputSettings);


const devices = getAudioDevices("wasapi_output_capture", "desktop-audio");
console.log("devices", devices);


setupRecording();


start();

setTimeout(() => {
    console.log("After 2 seconds");
    stop();
    shutdown();
}, 20000);



// async function main() {
//     console.log('开始执行，时间：', new Date().toLocaleTimeString());
//     start();
    
//     await sleep(10000); // 暂停 10 秒（10000毫秒）
    
//      stop();
//     console.log('10秒后执行，时间：', new Date().toLocaleTimeString());
// }

// main();