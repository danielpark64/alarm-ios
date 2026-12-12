#!/bin/bash
# 아이폰 8(iOS 16.7.16) 전용 탭·캡처 도구 — WebDriverAgent(WDA)를 go-ios로 직접 띄운다.
# 미니(iOS 17+)는 기존 scripts/ios-device-test.sh(Appium) 그대로 쓴다. 이 파일은 8만을 위한 다른 길이다.
#
# 왜 따로인가: Xcode 27은 iOS 16 기기를 못 다루고(devicectl은 17+), Xcode 27로 만든 WDA 실행 앱은
#   최소 iOS 17이라 8에 안 깔린다. 그래서 ~/xcode143tmp의 Xcode 14.3.1로 서명 없이 빌드한 뒤
#   팀 와일드카드 프로파일(T5Z6ACK2PU.*)로 손 서명해서 ideviceinstaller로 깔고, go-ios로 실행한다.
#
# 필요: go-ios(`npm i -g go-ios` → /opt/homebrew/bin/ios), libimobiledevice, 8에 DDI 16.4 마운트(재시동 뒤 `wake`가 알아서 함)
#
# 쓰는 법:
#   scripts/ios-device/wda8.sh start          WDA 실행 + 8100 포트 연결 + 화면 깨우기(재시동 뒤에도 이것만)
#   scripts/ios-device/wda8.sh shot <파일.png>  화면 캡처
#   scripts/ios-device/wda8.sh tap <x> <y>     좌표 탭(포인트 단위, 화면 414×736). 요소 click은 8에서 반응 없음
#   scripts/ios-device/wda8.sh home           홈 버튼
#   scripts/ios-device/wda8.sh app            지금 앞에 있는 앱 bundleId
#   scripts/ios-device/wda8.sh source         접근성 트리(텍스트)
#   scripts/ios-device/wda8.sh stop           WDA·포트 연결 끄기
#   scripts/ios-device/wda8.sh build          WDA 다시 빌드·서명·설치(프로파일 만료 2027-11-28 전후, 또는 앱이 지워졌을 때만)
set -e
U=${IOS8_UDID:-eb9c87802243c86d7f63cb0b04cd15784f60d8cc}
W=http://127.0.0.1:${WDA8_PORT:-8100}
WDA_ID=com.danielpark.wda.xctrunner
X14=${X14:-$HOME/xcode143tmp/Xcode.app/Contents/Developer}
LOG=$HOME/Library/Logs/wda8; mkdir -p "$LOG"

sid() {  # 세션이 없으면 만든다
  local s; s=$(curl -s -m 10 $W/status | python3 -c 'import sys,json;print(json.load(sys.stdin).get("sessionId") or "")' 2>/dev/null)
  [ -n "$s" ] && [ "$s" != "None" ] && { echo "$s"; return; }
  curl -s -X POST $W/session -H 'Content-Type: application/json' -d '{"capabilities":{"alwaysMatch":{}}}' \
    | python3 -c 'import sys,json;print(json.load(sys.stdin)["sessionId"])'
}
press_home() { curl -s -X POST $W/session/$(sid)/wda/pressButton -H 'Content-Type: application/json' -d '{"name":"home"}' >/dev/null; }

case "$1" in
  start)
    ideviceimagemounter -u $U list 2>/dev/null | grep -q ImageSignature || {
      D=$X14/Platforms/iPhoneOS.platform/DeviceSupport/16.4
      ideviceimagemounter -u $U "$D/DeveloperDiskImage.dmg" "$D/DeveloperDiskImage.dmg.signature"; }
    if ! curl -s -m 3 $W/status >/dev/null; then
      pkill -f "ios runwda --udid=$U" 2>/dev/null || true; pkill -f "ios forward ${W##*:}" 2>/dev/null || true
      nohup ios runwda --udid=$U --bundleid=$WDA_ID --testrunnerbundleid=$WDA_ID --xctestconfig=WebDriverAgentRunner.xctest >"$LOG/runwda.log" 2>&1 &
      nohup ios forward ${W##*:} 8100 --udid=$U >"$LOG/forward.log" 2>&1 &
      for _ in $(seq 1 40); do curl -s -m 2 $W/status >/dev/null && break; sleep 1; done
    fi
    curl -s -m 3 $W/status >/dev/null || { echo "✗ WDA가 안 뜸 — $LOG/runwda.log"; exit 1; }
    # 화면이 꺼져 있으면 캡처가 까맣게 나온다 — 홈 두 번(깨우기 + 잠금 화면 넘기기, 암호 없는 8 기준)
    press_home; sleep 1; press_home; sleep 1
    echo "• WDA OK ($W) — 앞 앱: $($0 app)";;
  stop) pkill -f "ios runwda --udid=$U" || true; pkill -f "ios forward ${W##*:}" || true; echo "• 껐음";;
  shot) curl -s $W/screenshot | python3 -c 'import sys,json,base64;open(sys.argv[1],"wb").write(base64.b64decode(json.load(sys.stdin)["value"]))' "${2:?파일}"; echo "$2";;
  tap)
    curl -s -X POST $W/session/$(sid)/actions -H 'Content-Type: application/json' -d "{\"actions\":[{\"type\":\"pointer\",\"id\":\"f1\",\"parameters\":{\"pointerType\":\"touch\"},\"actions\":[{\"type\":\"pointerMove\",\"duration\":0,\"x\":$2,\"y\":$3},{\"type\":\"pointerDown\",\"button\":0},{\"type\":\"pause\",\"duration\":100},{\"type\":\"pointerUp\",\"button\":0}]}]}" >/dev/null;;
  home) press_home;;
  app) curl -s $W/session/$(sid)/wda/activeAppInfo | python3 -c 'import sys,json;print(json.load(sys.stdin)["value"]["bundleId"])';;
  source) curl -s "$W/source?format=description" | python3 -c 'import sys,json;print(json.load(sys.stdin)["value"])';;
  build)
    SRC=$HOME/.appium/node_modules/appium-xcuitest-driver/node_modules/appium-webdriveragent
    # application-identifier가 정확히 T5Z6ACK2PU.* 이고 8이 들어 있는 프로파일(grep만으론 keychain 그룹에 걸려 아무거나 잡힘)
    PROF=""
    for p in "$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles/"*.mobileprovision; do
      d=$(security cms -D -i "$p" 2>/dev/null) || continue
      [ "$(plutil -extract Entitlements.application-identifier raw - <<<"$d" 2>/dev/null)" = "T5Z6ACK2PU.*" ] && grep -q "$U" <<<"$d" && { PROF=$p; break; }
    done
    [ -n "$PROF" ] || { echo "✗ 와일드카드 프로파일(T5Z6ACK2PU.*) 없음 — Xcode 27로 아무 WDA나 한 번 서명 빌드하면 생김"; exit 1; }
    ID=$(security find-identity -v -p codesigning | awk '/Apple Development/{print $2; exit}')
    T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
    rsync -a --exclude node_modules --exclude .git "$SRC/" "$T/src/"
    # Xcode 14의 actool이 macOS 27에서 시뮬레이터 런타임을 찾다 실패 → 아이콘 에셋만 뺀다
    sed -i '' '/Assets.xcassets in Resources \*\/,$/d' "$T/src/WebDriverAgent.xcodeproj/project.pbxproj"
    (cd "$T/src" && DEVELOPER_DIR=$X14 xcodebuild build-for-testing -project WebDriverAgent.xcodeproj -scheme WebDriverAgentRunner \
      -destination generic/platform=iOS -derivedDataPath "$T/dd" IPHONEOS_DEPLOYMENT_TARGET=15.0 \
      CODE_SIGNING_ALLOWED=NO PRODUCT_BUNDLE_IDENTIFIER=com.danielpark.wda >"$LOG/build.log" 2>&1) \
      || { echo "✗ 빌드 실패 — $LOG/build.log"; exit 1; }
    APP="$T/dd/Build/Products/Debug-iphoneos/WebDriverAgentRunner-Runner.app"
    security cms -D -i "$PROF" > "$T/p.plist"; /usr/libexec/PlistBuddy -x -c "Print Entitlements" "$T/p.plist" > "$T/ent.plist"
    /usr/libexec/PlistBuddy -c "Set :application-identifier T5Z6ACK2PU.$WDA_ID" "$T/ent.plist"
    cp "$PROF" "$APP/embedded.mobileprovision"
    find "$APP/PlugIns" "$APP/Frameworks" -maxdepth 3 \( -name "*.framework" -o -name "*.dylib" \) -exec codesign -f -s "$ID" {} \; 2>/dev/null
    codesign -f -s "$ID" --entitlements "$T/ent.plist" "$APP/PlugIns/WebDriverAgentRunner.xctest" 2>/dev/null
    codesign -f -s "$ID" --entitlements "$T/ent.plist" "$APP" 2>/dev/null
    ideviceinstaller -u $U install "$APP" | tail -1;;
  *) sed -n '2,22p' "$0"; exit 1;;
esac
