import { projectSchema, boardProfile, devices, type DeviceDefinition, type Project } from "../program";

import { pinName, pinInstance } from "./pins";
import { cppString } from "./strings";
export { cppString } from "./strings";
import { deviceFragment, pwmAssignments, groupFragment } from "./devices";
import { startupDiagnostics, wifiMonitorDeclarations, wifiMonitorLoop } from "./diagnostics";
import { robotFragment } from "./robot";
function header(message: string) { return message === "Float32" ? "float32" : message.toLowerCase(); }
export function generateFiles(input: Project) {
  const p = projectSchema.parse(input);
  const board=boardProfile(p.board);
  const assignments = pwmAssignments(p);
  const instances = p.entities.map((_,i)=>pinInstance(p.entities,i));
  const robots = p.entities.map((e, i) => e.kind === "device" ? deviceFragment(e, i, assignments[i], board, instances[i]) : e.kind === "robot" ? robotFragment(e, i, assignments[i][0], instances[i]) : e.kind === "group" ? groupFragment(e, i, assignments[i], board, instances[i]) : null);
  const includes = [...new Set(p.entities.filter(e => e.kind !== "robot" && e.kind !== "device" && e.kind !== "group").map(e => e.kind === "publisher" ? e.message : "Bool"))].sort().map(m => `#include <${["Vector3", "Twist"].includes(m) ? "geometry_msgs" : "std_msgs"}/msg/${header(m)}.h>`).join("\n");
  const declarations = p.entities.map((e, i) => (e.kind === "robot" || e.kind === "device" || e.kind === "group") ? robots[i]!.declarations : e.kind === "publisher"
    ? `${["Vector3", "Twist"].includes(e.message) ? "geometry_msgs" : "std_msgs"}__msg__${e.message} msg_${i};\nrcl_publisher_t pub_${i};\nrcl_timer_t timer_${i};${e.behavior === "counter" ? `\nint32_t counter_${i} = ${e.value};` : ""}`
    : `std_msgs__msg__Bool msg_${i};\nrcl_subscription_t sub_${i};`).join("\n\n");
  const callbacks = p.entities.map((e, i) => (e.kind === "robot" || e.kind === "device" || e.kind === "group") ? robots[i]!.callbacks : e.kind === "publisher" ? `void timer_callback_${i}(rcl_timer_t * timer, int64_t last_call_time)\n{\n    (void) last_call_time;\n    if (timer == nullptr) return;\n${e.behavior === "counter" ? `    counter_${i} = (counter_${i} == INT32_MAX) ? 0 : counter_${i} + 1;\n    msg_${i}.data = counter_${i};` : ["Vector3", "Twist"].includes(e.message) ? ["x", "y", "z"].map(axis => `    msg_${i}.${e.message === "Twist" ? "linear." : ""}${axis} = ${(e.vector ?? {x:0,y:0,z:0})[axis as "x" | "y" | "z"]};`).concat(e.message === "Twist" ? ["x", "y", "z"].map(axis => `    msg_${i}.angular.${axis} = ${(e.angular ?? {x:0,y:0,z:0})[axis as "x" | "y" | "z"]};`) : []).join("\n") : `    msg_${i}.data = ${e.message === "Bool" ? (e.value ? "true" : "false") : e.value};`}\n    if (!ros.publish(pub_${i}, &msg_${i})) {\n        ros.info(${cppString(`Failed to publish ${e.topic}`)});\n    }\n}` : `void subscription_callback_${i}(const void * input)\n{\n    if (input == nullptr) return;\n    const auto * msg = static_cast<const std_msgs__msg__Bool *>(input);\n    digitalWrite(${pinName(e,instances[i],"signal")}, msg->data ? ${e.activeLow ? "LOW : HIGH" : "HIGH : LOW"});\n}`).join("\n\n");
  const gpio = p.entities.flatMap((e,i) => e.kind === "subscriber" ? [`    pinMode(${pinName(e,instances[i],"signal")}, OUTPUT);\n    digitalWrite(${pinName(e,instances[i],"signal")}, ${e.activeLow ? "HIGH" : "LOW"});`] : []).join("\n");
  const setup = p.entities.map((e, i) => (e.kind === "robot" || e.kind === "device" || e.kind === "group") ? robots[i]!.setup : e.kind === "publisher" ? `    ok = ros.createPublisher(pub_${i},\n        ROSIDL_GET_MSG_TYPE_SUPPORT(${["Vector3", "Twist"].includes(e.message) ? "geometry_msgs" : "std_msgs"}, msg, ${e.message}), ${cppString(e.topic)});\n    ros.require(ok, ${cppString(`Failed to create publisher ${e.topic}`)});\n    ok = ros.createTimer(timer_${i}, ${e.period}, timer_callback_${i});\n    ros.require(ok, ${cppString(`Failed to create timer ${e.topic}`)});` : `    ok = ros.createSubscription(sub_${i},\n        ROSIDL_GET_MSG_TYPE_SUPPORT(std_msgs, msg, Bool), ${cppString(e.topic)},\n        &msg_${i}, subscription_callback_${i});\n    ros.require(ok, ${cppString(`Failed to create subscriber ${e.topic}`)});`).map((code,i)=>`${code}\n    ros.info(${cppString(`Element ready: ${p.entities[i].topic}`)});`).join("\n\n");
  const robotIncludes = [...new Set(robots.flatMap(r => r?.includes ?? []))].filter(h => !includes.includes(h)).join("\n");
  const i2c = p.entities.some(e => (e.kind === "robot" && ["imu-yaw", "tof-triple"].includes(e.behavior)) || (e.kind === "device" && !!(devices[e.device] as DeviceDefinition).addresses));
  const isPostOtaPeripheral = (e: Project["entities"][number]) =>
    (e.kind === "robot" && ["imu-yaw", "tof-triple"].includes(e.behavior)) ||
    (e.kind === "device" && (!!(devices[e.device] as DeviceDefinition).addresses || e.device === "max7219"));
  const order = (e: Project["entities"][number]) => e.kind === "device" && ["l298n", "tb6612"].includes(e.device) || e.kind === "robot" && e.behavior === "motor-pwm" ? 0 : e.kind === "device" && e.device === "vl53l0x" ? e.address === 0x29 ? 3 : 2 : 1;
  const sortedHardware = p.entities.map((e,i)=>({e,f:robots[i]})).sort((a,b)=>order(a.e)-order(b.e));
  const safeHardware = [gpio, ...sortedHardware.filter(r => !isPostOtaPeripheral(r.e)).map(r => r.f?.hardware ?? "")].filter(Boolean).join("\n");
  const vlReset = p.entities.flatMap((e,i)=>e.kind === "device" && e.device === "vl53l0x" && e.pins.xshut!==-1 ? [`    pinMode(${pinName(e,instances[i],"xshut")}, OUTPUT); digitalWrite(${pinName(e,instances[i],"xshut")}, LOW);`] : []).join("\n");
  const postOtaHardware = [
    ...(i2c ? [`    Wire.begin(i2c_SDA, i2c_SCL, 100000);`] : []),
    ...(vlReset ? [vlReset, "    delay(200);"] : []),
    ...sortedHardware.filter(r => isPostOtaPeripheral(r.e)).map(r => r.f?.hardware ?? "")
  ].filter(Boolean).join("\n");
  const bus = p.i2c ?? board.i2c;
  const robotLoop = robots.map(r => r?.loop ?? "").join("\n");
  const deps = [...new Set(robots.flatMap(r => r?.dependencies ?? []))];
  const wifi = p.transport === "wifi";
  const useOta = wifi && p.ota;
  const usePortal = wifi && p.networkPortal;
  const stepper=p.entities.some(e=>e.kind==="device"&&e.device==="stepper28byj");
  const usedEntityPins = new Set<number>();
  const nonLedEntityPins = new Set<number>();
  const pinConstants=p.entities.flatMap((e,i)=>{
    const isGroupPub = e.kind === "group" && (e.direction ?? "subscriber") === "publisher";
    const entries: [string,number][] = e.kind==="subscriber"?[["signal",e.pin]]:e.kind==="device"?devices[e.device].pins.filter(role=>e.pins[role.key]!==-1).map(role=>[role.key,e.pins[role.key]]):e.kind==="group"?(isGroupPub ? e.channels.filter(ch=>ch.source && ch.source!=="disabled" && ch.pin!==-1).flatMap(ch=>{
      const list: [string, number][] = [[ch.field, ch.pin]];
      if (ch.source === "hcsr04" && ch.echoPin !== undefined && ch.echoPin !== -1) list.push([`${ch.field}_echo`, ch.echoPin]);
      return list;
    }) : e.channels.filter(ch=>ch.target && ch.target!=="disabled" && ch.pin!==-1).map(ch=>[ch.field,ch.pin])):e.kind==="robot"? (e.behavior==="tof-triple"?["center","left","right"]:e.behavior==="wheel-encoders"?["leftA","leftB","rightA","rightB"]:e.behavior==="motor-pwm"?["pin","in1","in2"]:[]).map(role=>[role,Number(e[role as keyof typeof e])]):[];
    const isSimpleLed = e.kind === "subscriber" || (e.kind === "device" && (e.device === "led" || e.device === "digital-output"));
    for (const [, value] of entries) {
      usedEntityPins.add(value);
      if (!isSimpleLed) nonLedEntityPins.add(value);
    }
    return entries.map(([role,value])=>`const uint8_t ${pinName(e,instances[i],role)} = ${value};`);
  });
  if(i2c)pinConstants.push(`const uint8_t i2c_SDA = ${bus.sda};`,`const uint8_t i2c_SCL = ${bus.scl};`);
  const allUsedPins = new Set<number>(usedEntityPins);
  if (i2c) { allUsedPins.add(bus.sda); allUsedPins.add(bus.scl); nonLedEntityPins.add(bus.sda); nonLedEntityPins.add(bus.scl); }
  const candidateBootPin = board.bootButtonPin ?? -1;
  const bootPin = candidateBootPin >= 0 && !allUsedPins.has(candidateBootPin) ? candidateBootPin : -1;
  const portalStatusLed = board.builtInLed && !nonLedEntityPins.has(board.builtInLed.pin) ? board.builtInLed.pin : -1;
  const hasUserOled = p.entities.some(e => e.kind === "device" && (e.device === "ssd1306" || e.device === "sh110x"));
  const i2cPinsBlockedByNonI2c = !i2c && (usedEntityPins.has(bus.sda) || usedEntityPins.has(bus.scl));
  const portalOledSafe = !hasUserOled && !i2cPinsBlockedByNonI2c;
  const helperIncludes = [
    '#include "MicroROSHelper.h"',
    ...(useOta ? ['#include "OTAHelper.h"'] : []),
    ...(usePortal ? ['#include "NetworkPortalHelper.h"'] : [])
  ].join("\n");
  const portalConstants = usePortal
    ? [
        `const int BOOT_PIN = ${bootPin}; // Press BOOT on startup to open the AP portal (-1 disables)`,
        `const int PORTAL_STATUS_LED = ${portalStatusLed};`
      ]
    : [];
  const helperInstances = [
    "MicroROSHelper ros;",
    ...(useOta ? ["OTAHelper ota;"] : []),
    ...(usePortal ? ["NetworkPortalHelper portal;", "NetworkConfig net_cfg;"] : [])
  ].join("\n");
  const portalOledLine = portalOledSafe
    ? (i2c ? "    portal.initOLED(0x3C, i2c_SDA, i2c_SCL);" : "    portal.initOLED(0x3C);")
    : "    // Portal OLED auto-detect skipped to avoid conflicting with project pins or display.";
  const otaStartLines = useOta
    ? `    ota.begin();\n    ros.setIdleCallback([]() {\n        ota.handle();\n    });\n`
    : "";
  const networkSetup = wifi
    ? (usePortal
      ? `    portal.setStatusLedPin(PORTAL_STATUS_LED);\n${portalOledLine}\n\n    // Check physical BOOT button to clear NVS and open the captive portal.\n    if (BOOT_PIN >= 0) {\n        pinMode(BOOT_PIN, INPUT_PULLUP);\n        delay(50);\n        if (digitalRead(BOOT_PIN) == LOW) {\n            portal.showMessage("FORCED RESET", "BOOT button pressed", "Clearing NVS...", "Opening AP portal...");\n            portal.clearConfig();\n            portal.startFullPortal();\n            return;\n        }\n    }\n\n    // Load saved network config from NVS or fall back to compiled defaults.\n    if (portal.loadConfig(net_cfg)) {\n        ros.info("Network configuration loaded from NVS.");\n    } else {\n        net_cfg.ssid = WIFI_SSID;\n        net_cfg.password = WIFI_PASSWORD;\n        net_cfg.agent_ip = AGENT_IP;\n        net_cfg.agent_port = AGENT_PORT;\n    }\n\n    // Open captive portal immediately when SSID is empty or still a placeholder.\n    if (net_cfg.ssid == "YOUR_WIFI_SSID" || net_cfg.ssid == "TU_WIFI_SSID" || net_cfg.ssid.length() == 0) {\n        portal.showMessage("NO CONFIG", "WiFi SSID not set", "Starting AP...", "192.168.4.1");\n        portal.startFullPortal();\n        return;\n    }\n\n${startupDiagnostics(p)}\n    ros.info("Connecting to WiFi and the micro-ROS Agent...");\n    bool ok = ros.beginWiFi(NODE_NAME, EXECUTOR_HANDLES, ROS_DOMAIN,\n        net_cfg.ssid.c_str(), net_cfg.password.c_str(), net_cfg.agent_ip, net_cfg.agent_port);\n    if (!ok) {\n        portal.handleFailure(ros.wifiConnected(), net_cfg);\n        return;\n    }\n${otaStartLines}    portal.showMessage("MICRO-ROS OK", net_cfg.ssid.c_str(), ("IP: " + WiFi.localIP().toString()).c_str(), ${useOta ? '"OTA: /update"' : '"Agent active"'});`
      : `${startupDiagnostics(p)}\n    ros.info("Connecting to WiFi and the micro-ROS Agent...");\n    // In WiFi mode the helper reports local IP, gateway, RSSI and transport status.\n    bool ok = ros.beginWiFi(NODE_NAME, EXECUTOR_HANDLES, ROS_DOMAIN,\n        WIFI_SSID, WIFI_PASSWORD, AGENT_IP, AGENT_PORT);\n${useOta ? `    if (!ok && ros.wifiConnected()) {\n        ota.begin();\n        ros.setIdleCallback([]() {\n            ota.handle();\n        });\n    }\n` : ""}    ros.require(ok, "Failed to initialize micro-ROS: check transport, Agent and ROS_DOMAIN_ID");\n${otaStartLines}`)
    : `${startupDiagnostics(p)}\n    ros.info("Initializing Serial transport and micro-ROS Agent...");\n    bool ok = ros.beginSerial(NODE_NAME, EXECUTOR_HANDLES, ROS_DOMAIN, Serial, 115200);\n    ros.require(ok, "Failed to initialize micro-ROS: check transport, Agent and ROS_DOMAIN_ID");`;
  const allConstants = [...pinConstants, ...portalConstants].join("\n");
  const flowComment = usePortal || useOta
    ? "// Flow: safe outputs -> portal/NVS -> transport/node -> OTA -> sensors -> entities -> executor."
    : "// Flow: hardware -> transport/node -> entities -> timers -> executor.";
  const main = `// Generated by microROS Studio. Requires the base firmware repository.\n${flowComment}\n#include <Arduino.h>\n#include <stdint.h>\n${helperIncludes}\n${includes}\n${robotIncludes}\n\nconst size_t ROS_DOMAIN = ${p.domain};\nconst size_t EXECUTOR_HANDLES = ${p.entities.length};\nconst char NODE_NAME[] = ${cppString(p.nodeName)};\n${wifi ? `char WIFI_SSID[] = ${cppString(p.ssid)};\nchar WIFI_PASSWORD[] = ${cppString(p.password)};\nIPAddress AGENT_IP(${p.agentIp.split(".").map(Number).join(", ")});\nconst uint16_t AGENT_PORT = ${p.port};\n` : ""}\n${allConstants}\n\n${helperInstances}\n${wifi ? wifiMonitorDeclarations + "\n" : "// With Serial transport, ros.info() stays silent to protect the Agent protocol.\n"}${declarations}\n\n${callbacks}\n\nvoid setup()\n{\n${wifi ? `    Serial.begin(115200);${usePortal ? "\n    delay(300);" : ""}` : ""}\n    ros.info("Configuring hardware...");\n${safeHardware}\n    ros.info("Hardware configured.");\n${networkSetup}\n${postOtaHardware}\n    ros.info("Transport, node and executor initialized.");\n\n${setup}\n    ros.info("Node ready");\n}\n\nvoid loop()\n{\n${robotLoop}\n${useOta ? "    ota.handle();\n" : ""}${wifi ? wifiMonitorLoop : ""}    if (!ros.spinSome(${stepper?1:10})) {\n        ros.info("Failed to execute callbacks");\n    }\n    ${stepper?"delayMicroseconds(200);":"delay(10);"}\n}\n`;
  const buildFlags = ["-DCORE_DEBUG_LEVEL=0", "-Os", ...(board.flags ?? [])];
  const sections = [
    `[env:${p.board}]\nplatform = espressif32@7.1.2\nboard = ${board.platformio}\nframework = arduino`,
    `monitor_speed = 115200${p.board === "esp32cam" ? "\nmonitor_dtr = 0\nmonitor_rts = 0" : ""}\nboard_build.partitions = min_spiffs.csv`,
    `board_microros_transport = ${p.transport}\nboard_microros_distro = humble\nboard_microros_user_meta = colcon.meta`,
    ...(board.unflags?.length ? ["build_unflags =\n" + board.unflags.map(f=>"    "+f).join("\n")] : []),
    "build_flags =\n" + buildFlags.map(f=>"    "+f).join("\n"),
    ...(deps.length ? ["lib_deps =\n" + deps.map(d=>"    "+d).join("\n")] : []),
    "extra_scripts = post:merge-bin.py"
  ];
  const ini = sections.join("\n\n") + "\n";
  return { main, ini };
}
