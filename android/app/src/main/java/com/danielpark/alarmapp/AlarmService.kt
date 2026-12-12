package com.danielpark.alarmapp

import android.app.*
import android.content.Context
import android.content.Intent
import android.hardware.display.DisplayManager
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.UserManager
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.view.Display
import androidx.core.app.NotificationCompat
import com.facebook.react.ReactApplication
import com.facebook.react.bridge.Arguments
import expo.modules.notifications.service.NotificationsService

class AlarmService : Service() {

    private var mediaPlayer: MediaPlayer? = null
    private var vibrator: Vibrator? = null
    private var fadeHandler: Handler? = null
    private var fadeRunnable: Runnable? = null

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val alarmId = intent?.getIntExtra("alarmId", -1) ?: -1

        when (intent?.action) {
            ACTION_STOP -> {
                // 끈 시각을 적어 둔다(고친버그 47) — 끄는 순간 +1/+2분 보조 슬롯이 이미 발화해 울림 요청이 뒤따라 오면 isStaleRing이 버린다
                markStopped(alarmId, currentRinging)
                // 이 울림 동안 덮어쓴 앞 울림들도 함께 끈다(verify-fix WARN-A, 12-09) — 같은 분 일반+로테이션에서 로테이션이 덮어써도
                // 일반 알람의 네이티브 보조·늦은 울림을 막고, JS에 그 id들을 넘겨 grp 보조(Expo)까지 지우게 한다
                val overridden = overriddenRings.toList(); overriddenRings.clear()
                for (o in overridden) markStopped(o.alarmId, o)
                // 네이티브 +1/+2분 보조는 버튼 인텐트 id·지금 울림·덮어쓴 앞 울림 모두(32 기기 시험 12-09 — 버튼 인텐트 id만 보면
                // 덮어쓴 지금 울림의 보조가 남아 1분 뒤 다시 울렸다)
                val ringIds = (listOf(alarmId, currentRinging?.alarmId ?: -1) + overridden.map { it.alarmId }).filter { it >= 0 }.distinct()
                ringIds.forEach { cancelReps(it) }
                stopRinging()
                cancelPendingRingLaunch()
                cancelCoverRelaunch()
                cancelKeepFront()
                notifyStopped(currentRinging, overridden)
                currentRinging = null
                onRingingEnded()
                stopForeground(STOP_FOREGROUND_REMOVE)
                // 시작 번호로 멈춘다(고친버그 47, 세이람 1.2.7) — 끄는 사이 보조 슬롯의 울림 요청이 이미 줄에 들어와 있으면 그 요청이
                // startForeground를 부르기 전에 서비스가 끝나 "startForeground 미호출"로 앱이 죽을 수 있다. 그 울림은 isStaleRing이 버린다
                stopSelf(startId)
                return START_NOT_STICKY
            }
            ACTION_SNOOZE -> {
                // 지금 울리는 알람의 값을 먼저 쓴다(1.6.3) — 울림 카드의 "5분 후 다시"(JS snoozeAlarm·커버 화면)는 제목·소리 설정을
                // 다 싣지 않는다. 예전엔 extra가 없으면 soundOn=true로 떨어져 '진동만' 알람이 스누즈 뒤 소리로 울렸다.
                val cur = currentRinging
                val title = intent.getStringExtra(EXTRA_TITLE) ?: cur?.title ?: "⏰ 알람"
                val body  = intent.getStringExtra(EXTRA_BODY)  ?: cur?.body ?: ""
                val soundOn = if (intent.hasExtra("soundOn")) intent.getBooleanExtra("soundOn", true) else cur?.soundOn ?: true
                val vibOn   = if (intent.hasExtra("vibOn")) intent.getBooleanExtra("vibOn", true) else cur?.vibOn ?: true
                val volume  = if (intent.hasExtra("volume")) intent.getFloatExtra("volume", 1f) else cur?.volume ?: 1f
                val baseAlarmId = cur?.baseAlarmId ?: -1
                val workDate = cur?.workDate ?: ""
                val fireAt = cur?.fireAt ?: 0L
                // 스누즈 재알림도 같은 소리 — JS snoozeAlarm 경로엔 extra가 없으니 지금 울리던 소리를 쓴다
                val tone      = intent.getStringExtra("tone") ?: ringingTone
                val crescendo = if (intent.hasExtra("crescendo")) intent.getBooleanExtra("crescendo", false) else ringingCrescendo
                markStopped(alarmId, cur) // 미룬 울림의 늦은 보조 슬롯도 버린다(스누즈 재알림은 5분 뒤 시각이라 울린다)
                // 덮어쓴 앞 울림들은 미루지 않고 끈다(WARN-A) — 스누즈 재알림은 지금 울림 하나만. 보조는 JS가 baseAlarmIds로 지운다
                val overridden = overriddenRings.toList(); overriddenRings.clear()
                for (o in overridden) markStopped(o.alarmId, o)
                // 네이티브 보조는 버튼 인텐트 id·지금 울림·덮어쓴 앞 울림 모두(끄기와 같은 이유)
                val ringIds = (listOf(alarmId, cur?.alarmId ?: -1) + overridden.map { it.alarmId }).filter { it >= 0 }.distinct()
                ringIds.forEach { cancelReps(it) }
                stopRinging()
                cancelPendingRingLaunch()
                cancelCoverRelaunch()
                cancelKeepFront()
                // 스누즈는 notifyStopped를 보내지 않는다 — alarmStopped를 보내면 '한 번' 알람이 비활성화되어
                // 스누즈 재알림이 AlarmReceiver 게이트(baseAlarmId)에 막힌다. 대신 alarmSnoozed를 보내 JS가 Expo +1/+2분
                // 보조 알림만 지우고 울림 모달을 닫게 한다(1.6.3 — 커버 화면의 "5분 후 다시"는 JS를 거치지 않는다).
                currentRinging = null
                onRingingEnded()
                stopForeground(STOP_FOREGROUND_REMOVE)
                val otherIds = overridden.map { it.baseAlarmId }.filter { it >= 0 }
                scheduleSnooze(title, body, soundOn, vibOn, volume, tone, crescendo, baseAlarmId, workDate, fireAt, otherIds)
                emitSnoozed(body, baseAlarmId, otherIds)
                stopSelf(startId)
                return START_NOT_STICKY
            }
        }

        val title   = intent?.getStringExtra(EXTRA_TITLE) ?: "⏰ 알람"
        val body    = intent?.getStringExtra(EXTRA_BODY)  ?: ""
        val soundOn = intent?.getBooleanExtra("soundOn", true) ?: true
        val vibOn   = intent?.getBooleanExtra("vibOn", true) ?: true
        val volume  = intent?.getFloatExtra("volume", 1f) ?: 1f
        val baseAlarmId = intent?.getIntExtra("baseAlarmId", -1) ?: -1
        val tone      = intent?.getStringExtra("tone") ?: AlarmTones.DEFAULT
        val crescendo = intent?.getBooleanExtra("crescendo", false) ?: false
        // 근무일(1.6.3 울림 카드 날짜) — 예약이 실어 준 값, 없으면(옛 예약·요일 반복) 울린 날
        val workDate = intent?.getStringExtra("workDate")?.takeIf { WORK_DATE_RE.matches(it) }
            ?: java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
        // 원래 알람의 예정 발화 시각(AlarmReceiver가 실어 줌) — 스누즈 기록에 남겨 JS가 일정 변경을 판정한다
        val fireAt = intent?.getLongExtra("fireAt", 0L) ?: 0L
        val isRep = intent?.getBooleanExtra("isRep", false) ?: false
        val triggerAt = intent?.getLongExtra("triggerAt", 0L) ?: 0L

        // ── 고친버그 47(1.6.6, 세이람 1.2.7 AlarmService 이식) ──
        // 울리는 중 알림 [알람 끄기]를 +1분 보조 울림 순간(울린 지 약 60초)에 누르면, 보조 슬롯이 상시 알림(9001)을 새 시각으로 다시 알려
        // (+ Expo 보조 알림이 새로 올라와) 알림 줄이 다시 그려지거나 밀려 누른 자리가 본문이 됐다 → 울림 화면만 열리고 알람은 계속 울림.
        // 교대알람은 끌 때까지 이어 울리므로(세이람처럼 50초에 멈추지 않음) 같은 울림의 보조 슬롯은 할 일이 없다.
        // 폰을 쓰는 중(화면 켜짐·잠금 풀림)이면 9001·울림 화면·소리를 그대로 두고 끝낸다(세이람 gapEnd·조용한 제자리 고침과 같은 효과).
        // 서비스가 이미 포그라운드라 startForeground를 다시 부르지 않아도 된다(시스템이 "이미 포그라운드"면 기다리지 않음).
        // 화면 꺼짐·잠금이면 예전처럼 다시 알린다 — 잠금 화면에서는 전체 화면 알림이 울림 화면을 다시 띄운다(알람-맨앞).
        val cur = currentRinging
        val quietRep = isRep && cur != null && cur.alarmId == alarmId && isPhoneInUse(this)
        if (quietRep) {
            android.util.Log.w("AlarmService", "rep slot kept in place alarmId=$alarmId")
            return START_STICKY
        }
        // 끈(또는 미룬) 뒤에 늦게 도착한 같은 알람의 울림은 울리지 않는다 — 반복 알람은 AlarmReceiver 게이트(꺼진 알람)도 못 막는다
        if (isStaleRing(alarmId, baseAlarmId, triggerAt, System.currentTimeMillis())) {
            android.util.Log.w("AlarmService", "stale ring dropped alarmId=$alarmId triggerAt=$triggerAt")
            if (cur == null) {
                // startForegroundService로 왔으므로 startForeground는 반드시 부른다(안 부르면 시스템이 앱을 죽인다) — 올리자마자 내린다
                startForeground(NOTIFICATION_ID, buildNotification(title, body, alarmId, soundOn, vibOn, volume, tone, crescendo))
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf(startId)
            }
            // 다른 알람이 울리는 중이면 이미 포그라운드 — 지금 알림·울림을 그대로 둔다.
            // 돌려주는 값은 서비스 전체의 재시작 설정이 된다(검사반 W3, 12-09) — 울리는 중이면 START_STICKY를 지켜야
            // 시스템이 울림 서비스를 죽였을 때 다시 살린다. 울리는 것이 없을 때만 NOT_STICKY.
            return if (cur == null) START_NOT_STICKY else START_STICKY
        }
        ringingTone = tone
        ringingCrescendo = crescendo
        // 이번 울림의 시작 시각 — 울림 인텐트에 실어 보내, 끈 뒤에 늦게 도착한 인텐트를 MainActivity가 알아본다(1.6.2)
        ringStartedAt = maxOf(System.currentTimeMillis(), lastRingEndedAt + 1)

        startForeground(NOTIFICATION_ID, buildNotification(title, body, alarmId, soundOn, vibOn, volume, tone, crescendo))
        startRinging(soundOn, vibOn, volume, tone, crescendo)
        // 울리는 중 다른 알람이 와서 덮어쓰면 앞 울림을 적어 둔다(verify-fix WARN-A) — 앞 울림의 notifyStopped는 따로 안 가므로
        // 끌 때(ACTION_STOP·SNOOZE) 함께 처리한다. 같은 알람의 다시 울림은 적지 않는다. 울리는 것이 없으면 새 울림 묶음 시작.
        if (cur == null) overriddenRings.clear()
        else if (cur.alarmId != alarmId && overriddenRings.none { it.alarmId == cur.alarmId }) overriddenRings.add(cur)
        currentRinging = RingingInfo(title, body, alarmId, baseAlarmId, soundOn, vibOn, volume, workDate, fireAt)
        emitRingingEvent(title, body, alarmId, baseAlarmId, workDate)
        bringRingingActivityToFront(title, alarmId)
        // 이 울림의 예약 시각 — 예약 인텐트가 실어 준 triggerAt, 옛 예약(0)이면 예약 hour/min으로 만든 fireAt
        scheduleExpoRepGuard(baseAlarmId, if (triggerAt > 0L) triggerAt else fireAt)
        return START_STICKY
    }

    // ── 검사반 W1(12-09, 고친버그 47 보강) — 폰을 쓰는 중이면 Expo +1/+2분 보조 알림을 네이티브에서 취소 ──
    // 왜 네이티브인가: JS handleNotification(showRepNotification)은 expo-notifications가 앱이 RESUMED일 때만 부른다
    // (ExpoHandlingDelegate). 47번이 실제로 나는 때는 앱이 뒤에 있을 때라 JS 판정이 안 먹었다 — 그대로 올라온 보조 알림이
    // [알람 끄기] 줄을 밀어 그 순간 누른 손가락 밑이 본문이 됐다.
    // 사용자 결정(12-09 "폰 쓰는 중에만 막기"): 메인이 울리는 중이고 폰을 쓰는 중(화면 켜짐·잠금 풀림)일 때만 지운다.
    //  - 판단 시점은 보조 알림이 울리기 EXPO_REP_GUARD_LEAD_MS 전. 울리기 시작할 때 미리 지우면 그 사이 메인이 죽었을 때 예비가 없다.
    //  - 메인이 죽으면(프로세스가 죽으면) 이 Handler도 함께 사라져 아무것도 지우지 않는다 → 예비 보조 알림은 그대로 울린다(최우선).
    //  - 화면 꺼짐·잠금이면 지우지 않는다 → 예전처럼 다시 알림(잠금 화면 전체 화면 알림·워치 재진동).
    // 단일 진입점(cancelRepSeries)과의 관계: cancelRepSeries는 "그 묶음의 보조 알림을 다 지울 때"(끄기·스누즈·재예약)의 유일한 길이고
    // 그대로다. 여기는 지울 묶음을 정하는 곳이 아니라 "지금 울릴 차례인 한 칸"만, 울림을 대신하는 메인이 살아 있을 때 지운다 —
    // 나머지 칸은 예비로 남겨야 해서 일부러 한 칸씩이다. Android 보조는 grp_{시}_{분}_rep1..2뿐(로테이션 보조는 iOS 전용,
    // core.ts schedulePatternAlarmReps)이라 iOS 긴 묶음 문제(REP_MAX)와 무관하다. 지운 칸은 이미 울린 칸과 같은 상태라
    // 다음 재예약(rescheduleAll·refreshRepsOnly)이 평소처럼 다음 회차를 건다.
    // 칸 찾기(12-09 남은 한계 고침, 사용자 결정 "1.6.6에 고침"): 예전엔 본문 맨 앞 HH:MM으로 식별자·시각을 만들어, 하루 근무 변경으로
    // 시각이 바뀐 날(그땐 본문이 원래 시각이었다 — 지금은 바꾼 시각)엔 보조 시각을 원래 시각 +1분으로 잘못 계산해 못 지웠다. 이제는 실제 예약 정보로 찾는다 —
    // 이번 울림의 예약 시각(triggerAt)·알람 id(baseAlarmId)와, Expo가 저장한 예약 알림의 예약 시각·data.repIndex·data.alarmIds가
    // 맞는 grp_* 칸만(expoRepMatchesRing — JS src/utils/repGuard.ts expoRepBelongsToRing과 같은 규칙, logic-tests rep-guard).
    // 하루 근무 변경·자정 넘는 퇴근(근무일 다음 날)도 triggerAt이 실제 발화 시각이라 맞고, 같은 분에 다른 묶음 알람이 울려도
    // alarmIds가 달라 남의 칸을 안 지운다. 스누즈·보조 울림은 예약 시각이 달라 아무 칸도 안 맞는다(지울 것 없음).
    // 지킴이는 울림마다 쌓고(같은 분에 다른 알람이 이어 울려도 앞 울림 것이 남게) 울림이 끝나면(onRingingEnded) 한꺼번에 거둔다.
    private val expoRepGuardHandler = Handler(Looper.getMainLooper())

    private fun scheduleExpoRepGuard(baseAlarmId: Int, triggerAt: Long) {
        if (baseAlarmId < 0 || triggerAt <= 0L) return // 옛 예약 — 알람 id·시각을 모르면 지우지 않는다(덜 막는 쪽)
        val now = System.currentTimeMillis()
        for (i in 1..EXPO_REP_COUNT) {
            val expoAt = triggerAt + i * EXPO_REP_INTERVAL_MS // core.ts scheduleRepSeries Android 간격 60초와 같다
            if (expoAt - now < 1_000L) continue // 이미 울렸거나 곧 울림 — 판단할 틈이 없다
            expoRepGuardHandler.postDelayed({ runExpoRepGuard(i, baseAlarmId, triggerAt) },
                maxOf(0L, expoAt - EXPO_REP_GUARD_LEAD_MS - now))
        }
    }

    private fun runExpoRepGuard(i: Int, baseAlarmId: Int, triggerAt: Long) {
        // 메인이 울리는 중(이 프로세스가 살아 울림을 맡고 있음)이고 폰을 쓰는 중일 때만
        if (currentRinging == null || !isPhoneInUse(this)) {
            android.util.Log.w("AlarmService", "expo rep kept as backup rep$i alarm=$baseAlarmId")
            return
        }
        val ids = try {
            expo.modules.notifications.service.delegates.SharedPreferencesNotificationsStore(this).allNotificationRequests
                .mapNotNull { req ->
                    val at = (req.trigger as? expo.modules.notifications.notifications.triggers.DateTrigger)?.timestamp ?: return@mapNotNull null
                    val data = req.content?.body ?: return@mapNotNull null
                    val arr = data.optJSONArray("alarmIds") ?: return@mapNotNull null
                    val alarmIds = (0 until arr.length()).map { arr.optInt(it, -1) }
                    val repIndex = data.optInt("repIndex", -1)
                    if (repIndex == i && expoRepMatchesRing(req.identifier, repIndex, alarmIds, at, baseAlarmId, triggerAt)) req.identifier else null
                }
        } catch (_: Throwable) { emptyList() }
        if (ids.isEmpty()) {
            android.util.Log.w("AlarmService", "expo rep none matched rep$i alarm=$baseAlarmId")
            return
        }
        try { NotificationsService.removeScheduledNotifications(this, ids) } catch (_: Throwable) {}
        android.util.Log.w("AlarmService", "expo rep cancelled (phone in use) $ids")
    }

    private fun cancelExpoRepGuard() {
        expoRepGuardHandler.removeCallbacksAndMessages(null)
    }

    // 잠금/배경/타앱 사용 중 어떤 상태든 끄기 팝업을 화면 맨 앞으로 즉시 띄움
    // (AlarmManager 발화 직후 포그라운드 서비스 시작 시점은 백그라운드 액티비티 실행 제한의 예외에 해당)
    //
    // 폴더블(갤럭시 Z 플립 등)을 접은 상태에서 알람이 울리면 메인 디스플레이(기본, 0번)는
    // 접혀서 안 보이고 별도의 커버 디스플레이가 대신 켜진다. 이 전환에 걸리는 시간이
    // 매번 달라(약 100~400ms) 고정 딜레이로는 못 맞추는 경우가 있어, DisplayListener로
    // 커버 디스플레이가 실제로 켜지는 시점을 감지해서 그 디스플레이로 띄운다.
    // 일정 시간 내에 커버 디스플레이가 켜지지 않으면(=폴더가 닫혀있지 않은 일반적인 경우)
    // 기본 디스플레이로 띄운다.
    private var ringingDisplayListener: DisplayManager.DisplayListener? = null
    // 기다렸다 띄우기(1200ms 뒤 기본 화면) — 울린 직후 끄면 취소해야 한다(cancelPendingRingLaunch)
    private val ringLaunchHandler = Handler(Looper.getMainLooper())
    private var ringLaunchTimeout: Runnable? = null

    /**
     * 아직 실행 안 된 울림 화면 띄우기를 취소한다(1.6.2) — 끄기·스누즈·onDestroy 세 곳에서 부른다.
     * 워치·알림 버튼으로 울린 지 1.2초 안에 끄면 예전엔 이 대기가 남아 끈 뒤에 MainActivity가 잠금 위로 다시 떴다.
     */
    private fun cancelPendingRingLaunch() {
        ringLaunchTimeout?.let { ringLaunchHandler.removeCallbacks(it) }
        ringLaunchTimeout = null
        ringingDisplayListener?.let {
            try { (getSystemService(Context.DISPLAY_SERVICE) as DisplayManager).unregisterDisplayListener(it) } catch (_: Exception) {}
        }
        ringingDisplayListener = null
    }

    private fun bringRingingActivityToFront(title: String, alarmId: Int) {
        val dm = getSystemService(Context.DISPLAY_SERVICE) as DisplayManager
        val handler = ringLaunchHandler
        cancelPendingRingLaunch() // 앞 울림의 대기가 남아 있으면 정리
        var launched = false
        val token = ringStartedAt

        // 폴더가 닫혀 커버 디스플레이로 알람을 띄우는 경우, RN 기반 MainActivity는
        // 작은 커버 디스플레이에서 윈도우 재측정에 실패해 화면이 비어 보이는 문제가 있어
        // 대신 순수 네이티브 화면(CoverAlarmActivity, 끄기 버튼만 있음)을 띄운다.
        fun launch(displayId: Int?) {
            if (launched) return
            launched = true
            cancelPendingRingLaunch()
            // 띄우기 직전 재확인 — 그사이 꺼졌거나(스누즈 포함) 다른 울림으로 바뀌었으면 띄우지 않는다
            if (currentRinging == null || ringStartedAt != token) return
            try {
                val isCoverDisplay = displayId != null && displayId != Display.DEFAULT_DISPLAY
                // 잠금해제 전에는 MainActivity(RN)가 directBootAware가 아니라 실행 자체가 막힌다
                // (ActivityNotFoundException이 아래 catch에 조용히 삼켜져서 화면도 안 켜지고
                //  끄기 UI도 없는 상태가 됐음). 그 구간엔 네이티브 화면으로 대체한다.
                val intent = ringScreenIntent(alarmId, title, isCoverDisplay)
                val options = ActivityOptions.makeBasic()
                displayId?.let { options.setLaunchDisplayId(it) }
                startActivity(intent, options.toBundle())
                // 커버 디스플레이는 몇 초 지나면 삼성 자체 AOD 화면으로 강제 전환되어
                // 끄기 버튼이 화면 밖으로 밀려나므로, 알람이 꺼질 때까지 주기적으로
                // 다시 앞으로 띄워서 사용자가 끄기를 누를 기회를 계속 준다.
                if (isCoverDisplay) scheduleCoverRelaunch(alarmId, title, displayId!!)
            } catch (e: Exception) { e.printStackTrace() }
            // 기본 화면: 울리는 동안 홈 버튼·다른 앱에 가려지면 다시 맨 앞으로 올린다(커버 화면은 위의 재표시가 맡는다)
            if (displayId == null || displayId == Display.DEFAULT_DISPLAY) scheduleKeepFront(alarmId, title)
        }

        val alreadyOn = findRingingTargetDisplayId(dm)
        if (alreadyOn != null) { launch(alreadyOn); return }

        // 커버 디스플레이는 OFF -> DOZE -> ON 순서로 전환되며, DOZE 단계에서 이미
        // 화면이 사실상 켜지는 절차가 시작된 것이므로 ON까지 기다리지 않고 DOZE에서도 띄운다
        // (ON만 기다리면 타임아웃이 ON 전환보다 먼저 발동해 기본 디스플레이로 떨어지는 경우가 있었음).
        val listener = object : DisplayManager.DisplayListener {
            override fun onDisplayAdded(displayId: Int) {}
            override fun onDisplayRemoved(displayId: Int) {}
            override fun onDisplayChanged(displayId: Int) {
                if (displayId == Display.DEFAULT_DISPLAY) return
                val d = dm.getDisplay(displayId) ?: return
                if (d.state != Display.STATE_OFF) launch(displayId)
            }
        }
        ringingDisplayListener = listener
        dm.registerDisplayListener(listener, handler)
        val timeout = Runnable { launch(null) }
        ringLaunchTimeout = timeout
        handler.postDelayed(timeout, 1200L)
    }

    // 폴더블(갤럭시 Z 플립 등)을 접으면 기본 디스플레이(메인 화면)는 꺼지고
    // 별도의 커버 디스플레이가 켜진다. 기본 디스플레이로만 액티비티를 띄우면
    // 접힌 상태에서는 끄기 화면이 보이지 않으므로, 현재 켜져 있는 디스플레이 중
    // 기본 디스플레이가 아닌 것(커버 화면)이 있으면 그쪽을 우선 타겟한다.
    private fun findRingingTargetDisplayId(dm: DisplayManager): Int? {
        return try {
            val onDisplays = dm.displays.filter { it.state != Display.STATE_OFF }
            val cover = onDisplays.firstOrNull { it.displayId != Display.DEFAULT_DISPLAY }
            cover?.displayId
        } catch (e: Exception) { null }
    }

    /**
     * 울림 화면 인텐트. 커버 화면이거나 잠금해제 전(Direct Boot — MainActivity(RN)는 directBootAware가 아니라
     * 실행 자체가 막힌다)이면 네이티브 화면(CoverAlarmActivity), 아니면 앱 본 화면(MainActivity) 위의 RN 끄기 모달.
     */
    private fun ringScreenIntent(alarmId: Int, title: String, isCoverDisplay: Boolean): Intent {
        val locked = getSystemService(UserManager::class.java)?.isUserUnlocked == false
        return if (isCoverDisplay || locked) {
            Intent(this, CoverAlarmActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK
                putExtra("alarmId", alarmId)
                putExtra("title", title)
                putExtra("workDate", currentRinging?.workDate ?: "")
                // 기본 디스플레이에서 키가드 해제를 요청하면 보안 잠금 바운서가 떠서
                // 알람 화면을 가린다 — 커버 화면일 때만 해제를 요청하게 알려준다.
                putExtra("dismissKeyguard", isCoverDisplay)
            }
        } else {
            Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
                putExtra("alarmRinging", true)
                putExtra("ringAt", ringStartedAt)
            }
        }
    }

    // ── 가려지면 다시 맨 앞으로(1.6.1, 세이람 0eb9d8b 이식) ──
    private var keepFrontRunnable: Runnable? = null

    /**
     * 울리는 동안에만 KEEP_FRONT_INTERVAL_MS마다 "울림 화면이 맨 앞인가"를 보고, 홈 버튼·다른 앱에 가려졌으면 다시 올린다
     * (세이람 사용자 보고 "알람이 숨어 버림" — 소리는 계속인데 끌 곳이 안 보임).
     * 울림이 끝나면(끄기·스누즈·서비스 종료) cancelKeepFront가 멈춘다 — 끈 뒤에는 절대 튀어나오지 않는다.
     * 화면이 꺼져 있으면(전원 버튼) 다시 켜지 않고, 통화 중이면 통화 화면을 덮지 않는다.
     * "다른 앱 위에 표시"가 없으면 백그라운드에서 띄울 수 없으므로(Android 10+, 예외 없이 조용히 막힘) 돌리지 않는다.
     */
    private fun scheduleKeepFront(alarmId: Int, title: String) {
        cancelKeepFront()
        if (!canDrawOverlays()) return
        val dm = getSystemService(Context.DISPLAY_SERVICE) as DisplayManager
        val r = object : Runnable {
            override fun run() {
                if (currentRinging == null) return
                // 펼쳐서 울리다 접은 플립처럼 커버 화면이 켜져 있으면 기본 화면에 다시 띄우지 않는다
                val coverOn = findRingingTargetDisplayId(dm) != null
                val shown = MainActivity.inFront || CoverAlarmActivity.inFront
                if (!shown && coverRelaunchRunnable == null && !coverOn && isScreenOn() && !inCall()) {
                    try {
                        startActivity(ringScreenIntent(alarmId, title, false))
                    } catch (e: Exception) { e.printStackTrace() }
                }
                coverRelaunchHandler.postDelayed(this, KEEP_FRONT_INTERVAL_MS)
            }
        }
        keepFrontRunnable = r
        coverRelaunchHandler.postDelayed(r, KEEP_FRONT_INTERVAL_MS)
    }

    private fun cancelKeepFront() {
        keepFrontRunnable?.let { coverRelaunchHandler.removeCallbacks(it) }
        keepFrontRunnable = null
    }

    private fun isScreenOn(): Boolean =
        try { (getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive } catch (_: Exception) { true }

    private fun inCall(): Boolean = try {
        val mode = (getSystemService(Context.AUDIO_SERVICE) as AudioManager).mode
        mode == AudioManager.MODE_IN_CALL || mode == AudioManager.MODE_IN_COMMUNICATION || mode == AudioManager.MODE_RINGTONE
    } catch (_: Exception) { false }

    private fun canDrawOverlays(): Boolean =
        try { Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this) } catch (_: Exception) { false }

    private fun hasMultipleDisplays(): Boolean =
        try { (getSystemService(Context.DISPLAY_SERVICE) as DisplayManager).displays.size > 1 } catch (_: Exception) { false }

    private val coverRelaunchHandler = Handler(Looper.getMainLooper())
    private var coverRelaunchRunnable: Runnable? = null

    // 커버 디스플레이는 사용자 인터랙션 없이 몇 초가 지나면 삼성 AOD 화면으로 자동 전환되어
    // 끄기 버튼이 화면 밖으로 밀려난다. 알람이 멈출 때까지 일정 간격으로 CoverAlarmActivity를
    // 다시 앞으로 띄워서 AOD 전환 타이머를 계속 리셋시키고, 사용자에게 끄기를 누를 기회를 준다.
    private fun scheduleCoverRelaunch(alarmId: Int, title: String, displayId: Int) {
        cancelCoverRelaunch()
        val runnable = object : Runnable {
            override fun run() {
                if (currentRinging == null) return
                try {
                    val intent = Intent(this@AlarmService, CoverAlarmActivity::class.java).apply {
                        flags = Intent.FLAG_ACTIVITY_NEW_TASK
                        putExtra("alarmId", alarmId)
                        putExtra("title", title)
                    }
                    val options = ActivityOptions.makeBasic().apply { setLaunchDisplayId(displayId) }
                    startActivity(intent, options.toBundle())
                } catch (e: Exception) { e.printStackTrace() }
                coverRelaunchHandler.postDelayed(this, COVER_RELAUNCH_INTERVAL_MS)
            }
        }
        coverRelaunchRunnable = runnable
        coverRelaunchHandler.postDelayed(runnable, COVER_RELAUNCH_INTERVAL_MS)
    }

    private fun cancelCoverRelaunch() {
        coverRelaunchRunnable?.let { coverRelaunchHandler.removeCallbacks(it) }
        coverRelaunchRunnable = null
    }

    // 사용자가 끄기/스누즈 시 남은 +1분/+2분 rep 슬롯 즉시 취소
    // alarmId는 JS의 alarm.id(expo 알림 경로) 또는 mainNativeId/weekdaySlotId로 합성된
    // 네이티브 requestCode(AlarmService 자체 ringing 경로) 둘 중 하나일 수 있어
    // 가능한 모든 조합을 시도해 실제 예약된 rep PendingIntent를 찾아 취소함
    private fun cancelReps(alarmId: Int) {
        if (alarmId < 0) return
        val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val candidates = mutableListOf(alarmId)
        for (idx in 0..13) candidates.add(AlarmIds.mainNativeId(alarmId, idx))
        for (day in 0..6) candidates.add(AlarmIds.weekdaySlotId(alarmId, day))
        for (base in candidates) {
            for (repIdx in 1..2) {
                val code = AlarmIds.repSlotId(base, repIdx)
                val pi = PendingIntent.getBroadcast(
                    this, code,
                    Intent(this, AlarmReceiver::class.java),
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_NO_CREATE
                )
                if (pi != null) {
                    am.cancel(pi); pi.cancel()
                }
            }
        }
    }

    /**
     * 네이티브 경로(상시 알림의 "끄기" 버튼 — 워치로 브릿지되는 것도 이 버튼 —, 커버 화면 "끄기")로
     * 알람을 끄면 JS는 그 사실을 모른다. 그런데 +1분/+2분 재알림 중 Expo 쪽(grp_{h}_{m}_rep1/2)은
     * JS만 취소할 수 있어서, 인앱 팝업으로 끌 때(cancelExpoGroupReps)와 달리 1분·2분 뒤 두 번 더 울렸다.
     *
     * 두 갈래로 알린다:
     *  1) RN이 살아 있으면 alarmStopped 이벤트 즉시 전달
     *  2) RN이 죽어 있을 수 있으니 "마지막으로 끈 알람"을 prefs에도 남겨, JS가 다음 포그라운드 때
     *     AlarmModule.consumeLastStopped로 읽어 처리(rep 발화는 1~2분 뒤라 그 안에 앱이 열려야 효과가 있다)
     * JS는 baseAlarmId로 알람을 찾아 보조 알림 묶음 키를 만든다(repGuard.repGroupKeyForRing) — 본문은 그날 실제 시각 문구라(하루 근무 변경 날은
     * 바꾼 시각, 12-09) 키를 만드는 데 쓰지 않는다. body는 기록 유무 표시·호환용으로만 함께 남긴다.
     */
    private fun notifyStopped(info: RingingInfo?, overridden: List<RingingInfo> = emptyList()) {
        if (info == null) return
        // 덮어쓰인 앞 울림들의 알람 id(WARN-A) — JS stopRingIds가 지금 울림 id와 합쳐 그 전부의 grp 보조를 지운다
        val otherIds = overridden.map { it.baseAlarmId }.filter { it >= 0 }
        try {
            getSharedPreferences(PREFS_STOPPED, Context.MODE_PRIVATE).edit()
                .putString("body", info.body)
                .putInt("baseAlarmId", info.baseAlarmId)
                .putString("baseAlarmIds", otherIds.joinToString(","))
                .putLong("at", System.currentTimeMillis())
                .apply()
        } catch (e: Exception) { e.printStackTrace() }
        if (getSystemService(UserManager::class.java)?.isUserUnlocked == false) return
        try {
            val reactContext = (applicationContext as? ReactApplication)
                ?.reactHost?.currentReactContext ?: return
            val params = Arguments.createMap().apply {
                putString("body", info.body)
                putInt("baseAlarmId", info.baseAlarmId)
                putArray("baseAlarmIds", Arguments.createArray().apply { otherIds.forEach { pushInt(it) } })
            }
            reactContext.emitDeviceEvent("alarmStopped", params)
        } catch (e: Exception) { e.printStackTrace() }
    }

    // 포그라운드 JS로 알람 울림 이벤트 전달 (인앱 끄기/스누즈 UI 표시용)
    private fun emitRingingEvent(title: String, body: String, alarmId: Int, baseAlarmId: Int, workDate: String) {
        // 잠금해제 전(Direct Boot)에는 RN이 붙을 수 없어 어차피 no-op이다. 그런데 reactHost가
        // by lazy라 여기서 건드리는 순간 잠긴 상태에서 ReactHost 전체가 생성되면서
        // startForeground 5초 제한을 갉아먹는다. 잠겨 있으면 아예 만지지 않는다.
        // (이 구간에 놓친 이벤트는 잠금 해제 후 getCurrentRinging 복구 흐름이 메운다)
        if (getSystemService(UserManager::class.java)?.isUserUnlocked == false) return
        try {
            val reactContext = (applicationContext as? ReactApplication)
                ?.reactHost?.currentReactContext ?: return
            val params = Arguments.createMap().apply {
                putString("title", title)
                putString("body", body)
                putInt("alarmId", alarmId)
                putInt("baseAlarmId", baseAlarmId)
                putString("workDate", workDate)
            }
            reactContext.emitDeviceEvent("alarmRinging", params)
        } catch (e: Exception) { e.printStackTrace() }
    }

    // 스누즈했다고 JS에 알림(1.6.3) — Expo +1/+2분 보조 알림 취소·울림 모달 닫기. 커버 화면의 "5분 후 다시"는 JS를 거치지 않아
    // 이 이벤트가 유일한 통로다(JS snoozeRinging 경로는 직접도 지운다 — 취소는 멱등). 앱이 죽어 있으면 못 받는다(끄기 경로와 같은 한계).
    private fun emitSnoozed(body: String, baseAlarmId: Int, otherIds: List<Int> = emptyList()) {
        if (getSystemService(UserManager::class.java)?.isUserUnlocked == false) return
        try {
            val reactContext = (applicationContext as? ReactApplication)
                ?.reactHost?.currentReactContext ?: return
            val params = Arguments.createMap().apply {
                putString("body", body)
                putInt("baseAlarmId", baseAlarmId)
                putArray("baseAlarmIds", Arguments.createArray().apply { otherIds.forEach { pushInt(it) } }) // 덮어쓴 앞 울림들(WARN-A)
            }
            reactContext.emitDeviceEvent("alarmSnoozed", params)
        } catch (e: Exception) { e.printStackTrace() }
    }

    // tone: 알람마다 고른 소리(AlarmTones). crescendo: 점점 크게 — 켜면 아주 작게 시작해 20초 동안 키운다.
    // 꺼져 있으면 예전과 똑같이 15%에서 15초 동안 올린다(기존 동작 그대로).
    private fun startRinging(soundOn: Boolean, vibOn: Boolean, volume: Float = 1f, tone: String = AlarmTones.DEFAULT, crescendo: Boolean = false) {
        val targetVolume = volume.coerceIn(0f, 1f)
        val fadeStart = if (crescendo) CRESCENDO_START_VOLUME else FADE_START_VOLUME
        val fadeMs = if (crescendo) CRESCENDO_DURATION_MS else FADE_DURATION_MS
        if (soundOn && mediaPlayer?.isPlaying != true) {
            try {
                mediaPlayer = MediaPlayer().apply {
                    setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ALARM)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    )
                    val afd = resources.openRawResourceFd(AlarmTones.rawRes(tone))
                    setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                    afd.close()
                    isLooping = true
                    prepare()
                    val startVolume = fadeStart.coerceAtMost(targetVolume)
                    setVolume(startVolume, startVolume)
                    start()
                }
                startVolumeFade(targetVolume, fadeStart, fadeMs)
            } catch (e: Exception) { e.printStackTrace() }
        }

        // 진동
        if (vibOn) {
            try {
                vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
                } else {
                    @Suppress("DEPRECATION")
                    getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
                }
                val pattern = longArrayOf(0, 500, 300, 500, 300, 500)
                // USAGE_ALARM을 지정해야 무음/진동 끔 등 링거 모드 설정과 무관하게 항상 진동이 동작함
                val alarmAttrs = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build()
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator?.vibrate(VibrationEffect.createWaveform(pattern, 0), alarmAttrs)
                } else {
                    @Suppress("DEPRECATION")
                    vibrator?.vibrate(pattern, 0)
                }
            } catch (e: Exception) { e.printStackTrace() }
        }
    }

    // 알람 소리를 작게 시작해서 점점 사용자가 설정한 최대 볼륨까지 올림
    private fun startVolumeFade(targetVolume: Float, fadeStart: Float = FADE_START_VOLUME, fadeMs: Long = FADE_DURATION_MS) {
        val handler = Handler(Looper.getMainLooper())
        val totalSteps = (fadeMs / FADE_STEP_MS).toInt()
        val startVolume = fadeStart.coerceAtMost(targetVolume)
        var step = 0
        val runnable = object : Runnable {
            override fun run() {
                step++
                val volume = (startVolume + (targetVolume - startVolume) * step / totalSteps).coerceAtMost(targetVolume)
                mediaPlayer?.setVolume(volume, volume)
                if (step < totalSteps) handler.postDelayed(this, FADE_STEP_MS)
            }
        }
        fadeHandler = handler
        fadeRunnable = runnable
        handler.postDelayed(runnable, FADE_STEP_MS)
    }

    private fun stopRinging() {
        fadeRunnable?.let { fadeHandler?.removeCallbacks(it) }
        fadeHandler = null
        fadeRunnable = null
        mediaPlayer?.stop()
        mediaPlayer?.release()
        mediaPlayer = null
        vibrator?.cancel()
        vibrator = null
    }

    // AlarmStore 원장에는 넣지 않는다 — 스누즈는 수명 5분짜리 일회성 예약이라 부팅 복구 대상이 아니다.
    // 절충: 스누즈 대기 중에 재부팅하면 그 스누즈는 사라진다(원래 알람 예약은 정상 복구됨).
    // rescheduleAll(cancelNativeAlarms)은 스누즈를 지우지 않는다(1.6.3 — 앱만 다시 열어도 스누즈가 사라졌다). 대신
    //  1) baseAlarmId를 실어 지운·끈 알람의 스누즈는 AlarmReceiver 비활성 게이트가 막고,
    //  2) 대기 중 기록(PREFS_SNOOZE: 알람 id·근무일·원래 발화 시각)을 남겨, rescheduleAll 끝(reconcileSnooze)이 바뀐 일정으로
    //     그 근무일·그 시각에 더는 안 울리면(이날 끄기·하루 근무 변경·시간 변경) AlarmModule.cancelSnooze로 지운다.
    //  3) "마지막 스누즈"(PREFS_SNOOZED)도 남겨, 앱이 죽어 있어 alarmSnoozed를 못 받았으면 시작 때 Expo 보조 알림을 지운다.
    // alarmId extra는 넣지 않는다(-1 → 보조 울림·주간 재예약 없음).
    private fun scheduleSnooze(title: String, body: String, soundOn: Boolean, vibOn: Boolean, volume: Float, tone: String, crescendo: Boolean,
                               baseAlarmId: Int, workDate: String, fireAt: Long, otherIds: List<Int> = emptyList()) {
        android.util.Log.d("AlarmService", "snooze ${SNOOZE_MINUTES}min base=$baseAlarmId wdate=$workDate fireAt=$fireAt soundOn=$soundOn vibOn=$vibOn")
        val triggerAt = System.currentTimeMillis() + SNOOZE_MINUTES * 60 * 1000L
        val intent = Intent(this, AlarmReceiver::class.java).apply {
            putExtra("baseAlarmId", baseAlarmId)
            putExtra("workDate", workDate)
            putExtra("fireAt", fireAt)       // 다시 스누즈해도 원래 발화 시각을 잃지 않게
            putExtra("isSnooze", true)       // 울릴 때 대기 중 기록을 지우게(AlarmReceiver)
            putExtra(EXTRA_TITLE, title)
            putExtra(EXTRA_BODY, body)
            putExtra("recurrence", "once")
            putExtra("soundOn", soundOn)
            putExtra("vibOn", vibOn)
            putExtra("volume", volume)
            putExtra("tone", tone)
            putExtra("crescendo", crescendo)
            putExtra("triggerAt", triggerAt)  // 고친버그 47 — 끈 시각보다 뒤라 isStaleRing에 걸리지 않는다
        }
        val pi = PendingIntent.getBroadcast(
            this, AlarmIds.SNOOZE_REQUEST_CODE, intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
        AlarmScheduling.schedule(this, am, triggerAt, pi)
        try {
            getSharedPreferences(PREFS_SNOOZE, Context.MODE_PRIVATE).edit()
                .putInt("baseAlarmId", baseAlarmId)
                .putString("workDate", workDate)
                .putLong("fireAt", fireAt)
                .putLong("triggerAt", triggerAt)
                .apply()
            getSharedPreferences(PREFS_SNOOZED, Context.MODE_PRIVATE).edit()
                .putString("body", body)
                .putInt("baseAlarmId", baseAlarmId)
                .putString("baseAlarmIds", otherIds.joinToString(","))
                .putLong("at", System.currentTimeMillis())
                .apply()
        } catch (e: Exception) { e.printStackTrace() }
    }

    override fun onDestroy() {
        stopRinging()
        cancelPendingRingLaunch()
        cancelCoverRelaunch()
        cancelKeepFront()
        currentRinging = null
        overriddenRings.clear()
        onRingingEnded()
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }
    override fun onBind(intent: Intent?): IBinder? = null

    /**
     * 울림이 끝났을 때 화면 뒷정리(1.6.2) — 끄기·스누즈·서비스 종료 세 곳 모두에서 부른다.
     * MainActivity: 잠금 위 표시(setShowWhenLocked)를 풀어 보안 잠금이면 잠금 화면으로 돌아가게.
     * CoverAlarmActivity: 떠 있으면 닫는다(알림 "끄기"·워치로 끄면 onResume을 다시 안 거쳐 남았다).
     */
    private fun onRingingEnded() {
        cancelExpoRepGuard() // 끈·미룬·죽은 울림의 보조 지킴이는 거둔다(W1) — 다음 울림의 보조 알림을 지우지 않게
        // 끝난 시각 — 이보다 먼저 시작된 울림의 인텐트가 늦게 와도 MainActivity가 잠금 위 표시를 걸지 않는다(1.6.2)
        lastRingEndedAt = System.currentTimeMillis()
        try { MainActivity.onRingingEnded() } catch (e: Exception) { e.printStackTrace() }
        try { CoverAlarmActivity.onRingingEnded() } catch (e: Exception) { e.printStackTrace() }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            // 채널 이름은 시스템 알림 설정 화면에 보인다. 같은 id로 다시 만들면 이름만 갱신된다(언어 변경 반영).
            val ch = NotificationChannel(CHANNEL_ID, NativeStrings.get(this, "channel", "알람 울림"), NotificationManager.IMPORTANCE_HIGH).apply {
                setSound(null, null)
                enableVibration(false)
            }
            getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
        }
    }

    private fun buildNotification(title: String, body: String, alarmId: Int, soundOn: Boolean, vibOn: Boolean, volume: Float, tone: String, crescendo: Boolean): Notification {
        val stopPi = PendingIntent.getService(
            this, 10,
            Intent(this, AlarmService::class.java).apply {
                action = ACTION_STOP
                putExtra("alarmId", alarmId)
            },
            // UPDATE_CURRENT — 같은 requestCode라 없으면 처음 울린 알람의 alarmId가 굳는다(덮어쓴 울림을 끌 때 엉뚱한 id, 12-09)
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val snoozePi = PendingIntent.getService(
            this, 11,
            Intent(this, AlarmService::class.java).apply {
                action = ACTION_SNOOZE
                putExtra(EXTRA_TITLE, title); putExtra(EXTRA_BODY, body)
                putExtra("alarmId", alarmId)
                putExtra("soundOn", soundOn)
                putExtra("vibOn", vibOn)
                putExtra("volume", volume)
                putExtra("tone", tone)
                putExtra("crescendo", crescendo)
            },
            // UPDATE_CURRENT — 같은 requestCode라 없으면 처음 울린 알람의 alarmId가 굳는다(덮어쓴 울림을 끌 때 엉뚱한 id, 12-09)
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val openPi = PendingIntent.getActivity(
            this, 12,
            Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra("alarmRinging", true)
                putExtra("ringAt", ringStartedAt)
            },
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val b = NotificationCompat.Builder(this, CHANNEL_ID)
            // 어느 앱 알람인지(1.6.2, 세이람 1.2.3과 같은 "앱 이름 · …" 형식). 이 알림은 아이콘이 시스템 알람 아이콘이고
            // 접힌 상태에선 앱 이름이 안 보여(32 캡처) 제목에 넣는다. 교대알람은 알람 이름(근무 이름)이 가장 중요해
            // 세이람의 "알람이 울리는 중" 대신 알람 제목을 그대로 둔다. 본문(HH:MM …)은 JS가 만든 그날 실제 시각 문구 그대로 둔다
            // (하루 근무 변경 날은 바꾼 시각 — 12-09. 끄기 뒷정리는 본문이 아니라 baseAlarmId로 묶음을 찾는다).
            .setContentTitle("${NativeStrings.get(this, "appName", "교대알람")} · $title")
            .setContentText(body)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentIntent(openPi)
            // 갤럭시 Z 플립 커버 화면의 축소 알림 뷰는 액션이 2개면 커스텀 액션 대신
            // 기본 "앱 열기" 버튼만 보여주는 것으로 보여, 액션을 "끄기" 1개로 줄여 테스트
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, NativeStrings.get(this, "stop", "끄기"), stopPi)
            // ⚠️ setOngoing(true)인 알림은 Wear OS로 브릿지되지 않는다(공식 문서: ongoing/localOnly 제외).
            // 즉 워치에서 보이는 건 이 알림이 아니라 Expo 쪽 알림("알람 끄기" 액션, notifications/index.ts
            // registerNotificationCategories)이다. 워치에서 그 액션을 누르면 Expo 응답 리스너 →
            // AlarmModule.stopAlarm → 여기 ACTION_STOP으로 들어와 같은 뒷정리(notifyStopped)를 거친다.
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        // setFullScreenIntent는 시스템이 디스플레이 지정 없이 즉시 MainActivity를 띄워버려서
        // bringRingingActivityToFront()의 커버 디스플레이 타겟팅 시도보다 먼저 기본 디스플레이에
        // 태스크를 만들어버리는 경쟁 상태를 유발함(폴더 닫힘 시 끄기 화면이 안 보이는 원인) → 접는 폰(화면 둘 이상)은 달지 않는다.
        // 화면이 하나뿐인 일반 폰은 커버와 경쟁할 일이 없으므로 단다(1.6.1, 세이람 0eb9d8b) — "다른 앱 위에 표시"가 꺼져
        // 있거나 직접 띄우기가 어떤 이유로 막혀도 잠금·화면 꺼짐 상태에서는 시스템이 울림 화면을 띄운다.
        // 둘 다 떠도 MainActivity는 singleTask, CoverAlarmActivity는 singleInstance라 화면은 하나다.
        if (!hasMultipleDisplays()) {
            val fullScreenPi = PendingIntent.getActivity(
                this, 13,
                ringScreenIntent(alarmId, title, false),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
            b.setFullScreenIntent(fullScreenPi, true)
        }
        return b.build()
    }

    companion object {
        // 현재 울리고 있는 알람 정보 (RN 쪽이 재시작/포그라운드 복귀해도 끄기 팝업을 복구할 수 있도록)
        // alarmId는 합성 requestCode, baseAlarmId는 JS 알람 원본 id(없으면 -1 — 구버전 예약분)
        // soundOn·vibOn·volume — 울림 카드의 "5분 후 다시"가 같은 설정으로 다시 울리게(1.6.3). workDate — 카드의 근무일 날짜
        data class RingingInfo(val title: String, val body: String, val alarmId: Int, val baseAlarmId: Int = -1,
                               val soundOn: Boolean = true, val vibOn: Boolean = true, val volume: Float = 1f, val workDate: String = "",
                               val fireAt: Long = 0L)
        /** 스누즈 분 — JS constants SNOOZE_MIN과 같아야 한다(정적 체크 "1.6.3 울림 카드") */
        const val SNOOZE_MINUTES = 5
        val WORK_DATE_RE = Regex("""\d{4}-\d{2}-\d{2}""")
        @Volatile var currentRinging: RingingInfo? = null
        /** 이 울림 동안 덮어쓴 앞 울림들(verify-fix WARN-A, 12-09) — 끌 때 함께 끄고 JS에 id를 넘긴다. onStartCommand(메인 스레드)에서만 쓴다 */
        val overriddenRings = mutableListOf<RingingInfo>()
        // 지금 울리는 알람의 소리 — JS snoozeAlarm(extra 없음) 경로의 스누즈 재알림이 같은 소리를 쓰게
        @Volatile var ringingTone: String = AlarmTones.DEFAULT
        @Volatile var ringingCrescendo: Boolean = false
        // 울림 시작·끝 시각(1.6.2) — 울림 인텐트의 ringAt이 lastRingEndedAt 이하면 이미 끝난 울림의 인텐트다
        @Volatile var ringStartedAt: Long = 0L
        @Volatile var lastRingEndedAt: Long = 0L

        // 네이티브 경로로 마지막에 끈 알람 기록 — AlarmModule.consumeLastStopped가 읽고 지운다
        const val PREFS_STOPPED       = "AlarmLastStopped"
        // 대기 중인 스누즈(1.6.3) — AlarmModule.getPendingSnooze가 읽고, 울릴 때(AlarmReceiver)·cancelSnooze가 지운다
        const val PREFS_SNOOZE        = "AlarmPendingSnooze"
        // 마지막 스누즈(1.6.3) — 앱이 죽어 있어 alarmSnoozed를 못 받았을 때 AlarmModule.consumeLastSnoozed가 읽고 지운다
        const val PREFS_SNOOZED       = "AlarmLastSnoozed"

        /**
         * 폰을 쓰는 중인지 — 화면이 켜져 있고 잠금이 풀려 있음(알림 줄에서 [알람 끄기]를 누를 수 있는 상태). 모르면 false(예전처럼 다시 알림).
         * 세이람(1.2.7)은 "다른 앱 위에 표시"가 꺼져 있으면 예전처럼 다시 알리지만 교대알람은 그 조건을 두지 않는다:
         *  - 세이람은 슬롯마다 50초에 멈춰 다음 슬롯의 다시 알림이 울림을 되살리는 길이지만, 교대알람은 끌 때까지 이어 울린다.
         *  - 잠금이 풀린 채 쓰는 중이면 전체 화면 알림도 헤드업으로만 떠 울림 화면을 올리지 못한다(다시 알려도 얻는 것이 없음).
         *  - 실기기(12-09 32·노트): 표시가 켜져 있으면 울림 화면이 앞으로 오며 JS 재예약이 +1/+2분 네이티브 보조 예약을 지워 보조 울림이
         *    아예 안 온다. 보조 울림이 살아 있는 건 표시가 꺼져 앱이 뒤에 있을 때 — 47번이 실제로 나는 곳이 바로 여기다.
         */
        fun isPhoneInUse(ctx: Context): Boolean {
            val interactive = try { (ctx.getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive } catch (_: Exception) { false }
            val locked = try { (ctx.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isKeyguardLocked } catch (_: Exception) { true }
            return interactive && !locked
        }

        /**
         * 끈(또는 미룬) 알람 → 그 시각(고친버그 47, 세이람 1.2.7). 끄기와 +1/+2분 보조 슬롯 발화가 겹치면 AlarmReceiver가 이미 서비스를
         * 시작한 울림이 끄기 뒤에 도착한다 — 그 울림은 끈 울림의 것이니 버린다. 합성 id(a:)와 JS 원본 id(b:) 둘 다 적는다
         * (Expo [알람 끄기]는 JS 원본 id로, 9001 [끄기]는 합성 id로 들어온다). 메인 스레드(onStartCommand)에서만 읽고 쓴다.
         */
        private val stoppedAt = HashMap<String, Long>()
        /** 슬롯 예약 시각이 끈 시각 + 이 값 이하면 끈 울림의 것(발화와 전달 사이 지연 여유) */
        private const val STALE_MARGIN_MS = 2_000L
        /** 예약 시각을 모르는 옛 예약(1.6.6 이전에 걸린 것): 끈 뒤 이 시간 안에 온 같은 알람의 울림은 버린다 */
        private const val STALE_WINDOW_MS = 15_000L
        private const val STOPPED_KEEP_MS = 10 * 60_000L
        /**
         * 끈 기록을 늦은 울림 판정에 쓰는 시간(검사반 W2, 12-09). 늦은 울림은 끄기와 보조 슬롯 발화가 겹칠 때 몇 초 안에 온다 —
         * 오래된 기록을 쓰면 시계를 뒤로 돌린 뒤의 정상 울림(예약 시각이 끈 시각보다 앞)까지 버릴 수 있다. 끈 뒤 3분이 지나면 무시한다.
         */
        private const val STOPPED_VALID_MS = 3 * 60_000L

        private fun markStopped(alarmId: Int, cur: RingingInfo?) {
            val now = System.currentTimeMillis()
            stoppedAt.entries.removeAll { now - it.value > STOPPED_KEEP_MS }
            if (alarmId >= 0) { stoppedAt["a:$alarmId"] = now; stoppedAt["b:$alarmId"] = now }
            if (cur != null) {
                if (cur.alarmId >= 0) stoppedAt["a:${cur.alarmId}"] = now
                if (cur.baseAlarmId >= 0) stoppedAt["b:${cur.baseAlarmId}"] = now
            }
        }

        /** 끈 뒤에 늦게 도착한 같은 알람의 울림인지. 끈 뒤에 새로 건 것(스누즈·다음 날·시간 변경)은 예약 시각이 더 뒤라 울린다 */
        fun isStaleRing(alarmId: Int, baseAlarmId: Int, triggerAtMs: Long, nowMs: Long): Boolean {
            val at = listOfNotNull(
                if (alarmId >= 0) stoppedAt["a:$alarmId"] else null,
                if (baseAlarmId >= 0) stoppedAt["b:$baseAlarmId"] else null,
            ).maxOrNull() ?: return false
            // 끈 지 3분이 지났거나, 시계를 뒤로 돌려 지금이 끈 시각보다 앞이면 그 기록은 믿지 않는다(W2) — 정상 울림을 버리지 않는 쪽
            if (nowMs < at || nowMs - at > STOPPED_VALID_MS) return false
            return if (triggerAtMs > 0L) triggerAtMs <= at + STALE_MARGIN_MS else nowMs - at in 0 until STALE_WINDOW_MS
        }

        fun clearPendingSnooze(ctx: Context) {
            try { ctx.getSharedPreferences(PREFS_SNOOZE, Context.MODE_PRIVATE).edit().clear().apply() }
            catch (e: Exception) { e.printStackTrace() } // 잠금해제 전(Direct Boot)엔 못 연다 — 만료 검사가 대신 걸러 낸다
        }

        /** 예약 hour/min → 이번 발화의 예정 시각(ms). 지금보다 2분 넘게 뒤면 어제 것(자정 직후 늦게 온 보조 울림 등). 모르면 0 */
        fun fireAtOf(hour: Int, min: Int): Long {
            if (hour !in 0..23 || min !in 0..59) return 0L
            val now = System.currentTimeMillis()
            val cal = java.util.Calendar.getInstance().apply {
                set(java.util.Calendar.HOUR_OF_DAY, hour); set(java.util.Calendar.MINUTE, min)
                set(java.util.Calendar.SECOND, 0); set(java.util.Calendar.MILLISECOND, 0)
            }
            if (cal.timeInMillis > now + 2 * 60_000L) cal.add(java.util.Calendar.DAY_OF_MONTH, -1)
            return cal.timeInMillis
        }

        /** Expo 보조 알림 수 — JS constants ANDROID_REP_COUNT와 같아야 한다(정적 체크 W1) */
        private const val EXPO_REP_COUNT = 2
        /** Expo 보조 알림 간격 — JS repGuard ANDROID_REP_INTERVAL_MS와 같아야 한다(정적 체크 W1) */
        const val EXPO_REP_INTERVAL_MS = 60_000L
        /** 예약 시각 허용 오차 — JS repGuard REP_MATCH_TOLERANCE_MS와 같다 */
        const val REP_MATCH_TOLERANCE_MS = 1_000L

        /**
         * 이 Expo 보조 알림 칸이 이 울림의 것인가(고친버그 47 남은 한계 고침) — JS src/utils/repGuard.ts expoRepBelongsToRing과 같은 규칙.
         * grp_* 칸이고, 식별자 끝 번호 = repIndex, 울린 알람 id가 그 묶음(alarmIds)에 있고, 예약 시각 = 울림 예약 시각 + repIndex × 60초.
         */
        fun expoRepMatchesRing(identifier: String, repIndex: Int, alarmIds: List<Int>, repAt: Long, baseAlarmId: Int, triggerAt: Long): Boolean {
            if (!identifier.startsWith("grp_") || !identifier.endsWith("_rep$repIndex")) return false
            if (repIndex < 1 || baseAlarmId < 0 || triggerAt <= 0L) return false
            if (!(baseAlarmId in alarmIds)) return false
            return kotlin.math.abs(repAt - (triggerAt + repIndex * EXPO_REP_INTERVAL_MS)) < REP_MATCH_TOLERANCE_MS
        }
        /** 보조 알림이 울리기 이만큼 전에 폰 사용 여부를 본다(W1) — AlarmManager 전달 지연보다 넉넉히 */
        private const val EXPO_REP_GUARD_LEAD_MS = 5_000L

        const val CHANNEL_ID          = "alarm_ringing_ch"
        const val NOTIFICATION_ID     = 9001
        const val ACTION_STOP         = "com.danielpark.alarmapp.STOP"
        const val ACTION_SNOOZE       = "com.danielpark.alarmapp.SNOOZE"
        const val EXTRA_TITLE         = "title"
        const val EXTRA_BODY          = "body"

        // 알람 소리 페이드인 설정
        private const val FADE_START_VOLUME = 0.15f
        private const val FADE_DURATION_MS  = 15_000L
        private const val FADE_STEP_MS      = 1_000L
        // 점점 크게 울리기(알람별 설정, 기본 꺼짐) — JS constants/alarmTones.ts CRESCENDO_MS와 같은 20초
        private const val CRESCENDO_START_VOLUME = 0.02f
        private const val CRESCENDO_DURATION_MS  = 20_000L

        // 커버 디스플레이 AOD 강제 전환(약 4초)보다 짧게 잡아 끄기 화면을 계속 앞으로 띄움
        private const val COVER_RELAUNCH_INTERVAL_MS = 2_500L
        // 가려진 울림 화면을 다시 올리는 간격(세이람과 같은 2.5초)
        private const val KEEP_FRONT_INTERVAL_MS = 2_500L
    }
}
