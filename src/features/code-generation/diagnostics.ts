import type { Project } from "../program";

export function startupDiagnostics(p:Project){
 const start='    ros.info("Starting micro-ROS program");';
 // Refer to the active network configuration so NVS or local edits are reflected
 // in the monitor. The password is never printed.
 const ssidExpr = p.networkPortal ? "net_cfg.ssid" : "WIFI_SSID";
 const ipExpr = p.networkPortal ? "net_cfg.agent_ip" : "AGENT_IP";
 const portExpr = p.networkPortal ? "net_cfg.agent_port" : "AGENT_PORT";
 const configuration=p.transport==="wifi"?[
  ['Node          : ','NODE_NAME'],['ROS_DOMAIN_ID : ','ROS_DOMAIN'],['Handles       : ','EXECUTOR_HANDLES'],
  ['SSID          : ',ssidExpr],['Agent IP      : ',ipExpr],['Agent port    : ',portExpr]
 ].map(([label,value])=>`    Serial.print("${label}"); Serial.println(${value});`).join("\n"):'    // The Serial port is reserved for the Agent binary protocol.';
 return `${start}\n${configuration}`;
}
export const wifiMonitorDeclarations=`// Track connection changes without blocking controllers.
bool wifi_was_connected = true;
uint32_t wifi_last_warning_ms = 0;
const uint32_t WIFI_WARNING_PERIOD_MS = 1000;`;
export const wifiMonitorLoop=`    if (!ros.wifiConnected()) {
        const uint32_t now = millis();
        if (wifi_was_connected || static_cast<uint32_t>(now - wifi_last_warning_ms) >= WIFI_WARNING_PERIOD_MS) {
            ros.info("WiFi connection lost. Check the network and Agent.");
            wifi_last_warning_ms = now;
        }
        wifi_was_connected = false;
        delay(10);
        return;
    }
    if (!wifi_was_connected) {
        ros.info("WiFi connection restored. Resuming the executor.");
        wifi_was_connected = true;
    }
`;
