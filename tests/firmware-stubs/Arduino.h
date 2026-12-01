#pragma once
// Minimal host-only API doubles. These check generated C++ syntax, not SDK compatibility.
#include <cstdint>
#include <cstddef>
#include <string>
#ifdef TEST_CAPTURE_LOGS
#include <vector>
inline std::vector<std::string> test_info_messages;
#endif
inline uint32_t test_clock_ms = 100;
inline bool test_wifi_connected = true;
inline bool test_begin_wifi_result = true;
inline bool test_portal_has_nvs = false;
inline std::string test_portal_nvs_ssid = "SavedWiFi";
inline unsigned test_spin_calls = 0, test_serial_text_calls = 0, test_max_delay_ms = 0;
inline unsigned test_ota_begin_calls = 0, test_ota_handle_calls = 0, test_idle_cb_set = 0;
inline unsigned test_portal_clear_calls = 0, test_portal_full_calls = 0, test_portal_agent_calls = 0, test_portal_oled_calls = 0;
inline int test_portal_status_led = -99;
#define HIGH 1
#define LOW 0
#define OUTPUT 1
#define INPUT 0
#define INPUT_PULLUP 2
#define CHANGE 3
#define IRAM_ATTR
#define PI 3.14159265358979323846
#define portMUX_INITIALIZER_UNLOCKED 0
#define ROSIDL_GET_MSG_TYPE_SUPPORT(package, category, name) nullptr
#define constrain(x, a, b) ((x) < (a) ? (a) : ((x) > (b) ? (b) : (x)))
using portMUX_TYPE = int;
inline void portENTER_CRITICAL_ISR(int*) {}
inline void portEXIT_CRITICAL_ISR(int*) {}
inline void portENTER_CRITICAL(int*) {}
inline void portEXIT_CRITICAL(int*) {}
inline int test_pin_mode[48] = {};
inline void pinMode(int pin, int mode) { if (pin >= 0 && pin < 48) test_pin_mode[pin] = mode; }
inline int test_gpio_state[48] = {};
inline int test_adc_value[48] = {};
inline int test_digital_input[48] = {
 -1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,
 -1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,
 -1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1
};
inline void digitalWrite(int pin, int val) { if (pin >= 0 && pin < 48) test_gpio_state[pin] = val; }
inline bool digitalRead(int pin) {
 if (pin < 0 || pin >= 48) return false;
 if (test_digital_input[pin] >= 0) return test_digital_input[pin] != 0;
 return test_pin_mode[pin] == INPUT_PULLUP;
}
inline uint32_t millis() { return test_clock_ms; }
inline void delay(int ms) { if(static_cast<unsigned>(ms)>test_max_delay_ms)test_max_delay_ms=ms; }
inline void delayMicroseconds(int) {}
inline uint32_t test_pwm_duty[16] = {};
inline uint32_t test_tone_frequency[16] = {};
inline bool test_tone_failure = false;
inline void ledcWrite(int channel,uint32_t duty) { test_pwm_duty[channel]=duty; }
inline uint32_t ledcWriteTone(int channel,uint32_t frequency) {
 if(!frequency){ledcWrite(channel,0);test_tone_frequency[channel]=0;return 0;}
 if(test_tone_failure)return 0;
 test_tone_frequency[channel]=frequency;ledcWrite(channel,511);return frequency;
}
inline uint32_t ledcSetup(int,int,int) { return 1000; }
inline void ledcAttachPin(int,int) {}
inline int digitalPinToInterrupt(int x) { return x; }
inline void attachInterrupt(int, void(*)(), int) {}
class String {
 std::string s_;
public:
 String() = default;
 String(const char* s) : s_(s ? s : "") {}
 String(const std::string& s) : s_(s) {}
 const char* c_str() const { return s_.c_str(); }
 size_t length() const { return s_.length(); }
 bool operator==(const char* other) const { return s_ == (other ? other : ""); }
 bool operator==(const String& other) const { return s_ == other.s_; }
 String operator+(const String& other) const { return String(s_ + other.s_); }
 friend String operator+(const char* lhs, const String& rhs) { return String(std::string(lhs ? lhs : "") + rhs.s_); }
};
struct SerialStub { void begin(int) {} template<class T> void print(const T&) {++test_serial_text_calls;} template<class T> void println(const T&) {++test_serial_text_calls;} };
inline SerialStub Serial;
struct IPAddress {
 int a=0,b=0,c=0,d=0;
 IPAddress() = default;
 IPAddress(int a,int b,int c,int d):a(a),b(b),c(c),d(d){}
 String toString() const { return String("192.168.1.50"); }
};
struct WiFiStub { IPAddress localIP() const { return IPAddress(192,168,1,50); } };
inline WiFiStub WiFi;
struct rcl_publisher_t {};
struct rcl_subscription_t {};
struct rcl_timer_t {};
struct std_msgs__msg__Int32 { int32_t data = 0; };
struct std_msgs__msg__Float32 { float data = 0; };
struct std_msgs__msg__Bool { bool data = false; };
struct geometry_msgs__msg__Vector3 { double x = 0, y = 0, z = 0; };
struct geometry_msgs__msg__Twist { geometry_msgs__msg__Vector3 linear, angular; };
struct MicroROSHelper {
 typedef void (*IdleCallback)();
 template<class... T> bool beginWiFi(T...) { return test_begin_wifi_result; }
 template<class... T> bool beginSerial(T...) { return true; }
 template<class... T> bool createPublisher(T...) { return true; }
 template<class... T> bool createSubscription(T...) { return true; }
 template<class... T> bool createTimer(T...) { return true; }
 template<class... T> bool publish(T...) { return true; }
 void setIdleCallback(IdleCallback) { ++test_idle_cb_set; }
 void require(bool,const char*,IdleCallback = nullptr) {}
 void info(const char* message) {
#if defined(TEST_CAPTURE_LOGS) && defined(MICRO_ROS_TRANSPORT_ARDUINO_WIFI)
 test_info_messages.emplace_back(message);
#endif
 }
 bool wifiConnected() { return test_wifi_connected; }
 bool spinSome(int) { ++test_spin_calls; return true; }
};
struct OTAHelper {
 bool begin(const char* = "/update") { ++test_ota_begin_calls; return true; }
 void handle() { ++test_ota_handle_calls; }
 void stop() {}
};
struct NetworkConfig {
 String ssid = "";
 String password = "";
 IPAddress agent_ip{192, 168, 1, 100};
 uint16_t agent_port = 8888;
};
struct NetworkPortalHelper {
 void setStatusLedPin(int pin) { test_portal_status_led = pin; }
 bool initOLED(uint8_t = 0x3C, int = -1, int = -1) { ++test_portal_oled_calls; return false; }
 void showMessage(const char*, const char*, const char* = "", const char* = "", const char* = "") {}
 bool loadConfig(NetworkConfig& cfg) {
  if (!test_portal_has_nvs) return false;
  cfg.ssid = String(test_portal_nvs_ssid);
  cfg.password = String("");
  cfg.agent_ip = IPAddress(192, 168, 1, 100);
  cfg.agent_port = 8888;
  return true;
 }
 void clearConfig() { ++test_portal_clear_calls; }
 void startFullPortal() { ++test_portal_full_calls; }
 void startAgentPortal(const NetworkConfig&) { ++test_portal_agent_calls; }
 void handleFailure(bool wifi_connected, const NetworkConfig& cfg) {
  if (!wifi_connected) startFullPortal();
  else startAgentPortal(cfg);
 }
};
struct WireStub { void begin(int,int,int) {} };
inline WireStub Wire;
struct QuaternionStub { double x() const {return 0;} double y() const {return 0;} double z() const {return 0;} double w() const {return 1;} };
struct Adafruit_BNO055 { Adafruit_BNO055(int,int,void* = nullptr) {} bool begin() {return true;} void setExtCrystalUse(bool) {} QuaternionStub getQuat() {return {};} };
struct VL53L0X_RangingMeasurementData_t { int RangeStatus = 0, RangeMilliMeter = 0; };
struct Adafruit_VL53L0X { bool begin(int) {return true;} void rangingTest(VL53L0X_RangingMeasurementData_t*,bool) {} };

inline void analogReadResolution(int) {}
inline int analogRead(int pin) { return (pin >= 0 && pin < 48 && test_adc_value[pin]) ? test_adc_value[pin] : 2048; }
inline unsigned long pulseIn(int,int,unsigned long) { return 1000; }
#define MPU6050_RANGE_8_G 0
#define MPU6050_BAND_21_HZ 0
#define DHT11 11
#define SSD1306_SWITCHCAPVCC 2
#define SSD1306_WHITE 1
#define SH110X_WHITE 1
struct sensors_event_t { struct {float x=0,y=0,z=0;} acceleration; };
struct Adafruit_MPU6050 { bool begin(int,void*) {return true;} void setAccelerometerRange(int) {} void setFilterBandwidth(int) {} void getEvent(sensors_event_t*,sensors_event_t*,sensors_event_t*) {} };
struct DHT { DHT(int,int) {} void begin() {} float readTemperature(){return 20;} float readHumidity(){return 50;} };
struct DisplayStub { template<class... T> DisplayStub(T...) {} template<class... T> bool begin(T...){return true;} void clearDisplay() {} void setTextSize(int) {} void setTextColor(int) {} void setCursor(int,int) {} void display() {} void print(int) {} };
using Adafruit_SSD1306 = DisplayStub;
using Adafruit_SH1106G = DisplayStub;
struct TM1637Display { TM1637Display(int,int) {} void setBrightness(int) {} void showNumberDec(int) {} };

#define ADC_11db 3
inline uint32_t touchRead(int) {return 30;}
inline float temperatureRead() {return 42;}
inline uint32_t analogReadMilliVolts(int) {return 250;}
inline void analogSetPinAttenuation(int,int) {}
struct LiquidCrystal_PCF8574 { LiquidCrystal_PCF8574(int){} template<class... T> void begin(T...){} void setBacklight(int){} void clear(){} void setCursor(int,int){} template<class T> void print(T){} };
struct MD_MAX72XX { enum {FC16_HW=0,INTENSITY=1}; MD_MAX72XX(int,int,int,int,int){} bool begin(){return true;} void control(int,int){} void clear(){} void setRow(int,int,uint8_t){} };
struct AccelStepper { enum {HALF4WIRE=8}; AccelStepper(int,int,int,int,int){} void setMaxSpeed(float){} void setAcceleration(float){} void setCurrentPosition(long){} void disableOutputs(){} void enableOutputs(){} void moveTo(long){} void run(){} long distanceToGo(){return 0;} };
