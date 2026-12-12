package com.danielpark.alarmapp

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray

class AlarmModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName() = "AlarmModule"

    /**
     * alarmId      - PendingIntent requestCode용 합성 슬롯 ID (mainNativeId/weekdaySlotId 산식)
     * triggerAtMs  - 발동 시각 (Unix ms)
     * title        - 알림 제목
     * body         - 알림 본문
     * recurrence   - "once" | "daily" | "weekly" | "weekdays" | "weekends"
     * hour / min   - 반복 재스케줄용
     * weekday      - Calendar 요일(1=일,2=월..7=토), 해당없으면 -1
     * soundOn      - 알람 소리 재생 여부
     * vibOn        - 진동 여부
     * volume       - 알람 최대 볼륨 (0.0~1.0, 사용자가 설정에서 지정한 알람 기본 볼륨)
     * tone         - 알람 소리 id(AlarmTones, JS constants/alarmTones.ts) — 원장에도 남겨 재부팅 뒤에도 같은 소리
     * crescendo    - 점점 크게 울리기(작게 시작해 20초 동안 키움)
     * baseAlarmId  - JS 알람 원본 id (합성 아님) — AlarmReceiver의 비활성 차단 게이트가
     *                activeAlarmIds(bare id 목록)와 비교할 때 사용. 합성 requestCode와
     *                bare id를 비교하면 항상 불일치라 게이트가 전체 차단이 되는 버그가 있었음.
     */
    @ReactMethod
    fun scheduleAlarm(
        alarmId: Int, triggerAtMs: Double,
        title: String, body: String,
        recurrence: String, hour: Int, min: Int, weekday: Int,
        soundOn: Boolean, vibOn: Boolean, volume: Double,
        baseAlarmId: Int,
        tone: String, crescendo: Boolean,
        workDate: String
    ) {
        val ctx = reactContext
        val entry = AlarmStore.Entry(
            requestCode = alarmId,
            triggerAtMs = triggerAtMs.toLong(),
            title = title, body = body,
            recurrence = recurrence, hour = hour, min = min, weekday = weekday,
            soundOn = soundOn, vibOn = vibOn, volume = volume.toFloat(),
            baseAlarmId = baseAlarmId,
            tone = tone, crescendo = crescendo,
            workDate = workDate,
        )
        AlarmScheduling.arm(ctx, entry)
        // 재부팅·앱 교체로 AlarmManager가 비워져도 BootReceiver가 되살릴 수 있게 원장에 남긴다.
        AlarmStore.put(ctx, entry)
    }

    // ── 알람 소리 미리듣기(소리 고르기 시트) — 미디어 음량으로 ms만큼만. 실제 알람(AlarmService)과 무관 ──
    private var previewPlayer: MediaPlayer? = null
    private val previewHandler = Handler(Looper.getMainLooper())
    private val previewStopper = Runnable { releasePreview() }

    @ReactMethod
    fun previewTone(tone: String, ms: Int) {
        previewHandler.post {
            releasePreview()
            try {
                val afd = reactContext.resources.openRawResourceFd(AlarmTones.rawRes(tone))
                previewPlayer = MediaPlayer().apply {
                    setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                            .build()
                    )
                    setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                    afd.close()
                    prepare()
                    start()
                }
                previewHandler.postDelayed(previewStopper, ms.toLong().coerceAtLeast(0L))
            } catch (e: Exception) { e.printStackTrace(); releasePreview() }
        }
    }

    @ReactMethod
    fun stopPreview() {
        previewHandler.post { releasePreview() }
    }

    private fun releasePreview() {
        previewHandler.removeCallbacks(previewStopper)
        previewPlayer?.let { try { it.stop() } catch (_: Exception) {}; it.release() }
        previewPlayer = null
    }

    @ReactMethod
    fun cancelAlarm(alarmId: Int) {
        cancelOne(alarmId)
        AlarmStore.remove(reactContext, listOf(alarmId))
    }

    // 취소 대상이 알람당 수십 개라 개별 브릿지 호출 대신 배열로 한 번에 받는다 — JS
    // cancelNativeAlarms가 이 메서드를 우선 사용(브릿지 왕복 약 70회 → 1회)
    @ReactMethod
    fun cancelAlarms(alarmIds: ReadableArray) {
        val ids = ArrayList<Int>(alarmIds.size())
        for (i in 0 until alarmIds.size()) {
            val id = alarmIds.getInt(i)
            cancelOne(id)
            ids.add(id)
        }
        // 원장 정리는 반드시 한 번에 — id마다 지우면 rescheduleAll 한 번에 디스크 쓰기가 수십 번 발생한다.
        AlarmStore.remove(reactContext, ids)
    }

    /**
     * 원장에 남아 있는데 더 이상 존재하지 않는 알람(=삭제분)의 예약을 싹 정리한다.
     *
     * JS의 rescheduleAll은 "현재 알람 목록"만 순회하며 cancelNativeAlarms를 부르므로,
     * 목록에서 이미 빠진 삭제 알람은 취소 호출을 한 번도 못 받는다(useAlarms.deleteAlarm이
     * 필터링된 목록을 넘기기 때문). 원장이 생기기 전에는 그 잔여 예약이 게이트에 막히다가
     * 14일 뒤 자연 소멸했지만, 이제는 원장에 남아 부팅마다 되살아나므로 반드시 걷어내야 한다.
     *
     * baseAlarmId 기준으로 판정하므로 JS는 "살아있는 알람 id 목록"만 넘기면 되고,
     * 앞으로 어떤 삭제 경로가 추가돼도 유령 예약이 생기지 않는다.
     */
    @ReactMethod
    fun syncActiveAlarms(baseIds: ReadableArray) {
        val alive = HashSet<Int>(baseIds.size())
        for (i in 0 until baseIds.size()) alive.add(baseIds.getInt(i))

        val stale = AlarmStore.all(reactContext).filter { it.baseAlarmId >= 0 && it.baseAlarmId !in alive }
        if (stale.isEmpty()) return
        for (e in stale) cancelOne(e.requestCode)
        AlarmStore.remove(reactContext, stale.map { it.requestCode })
    }

    private fun cancelOne(alarmId: Int) {
        val ctx = reactContext
        val intent = Intent(ctx, AlarmReceiver::class.java)
        val pi = PendingIntent.getBroadcast(
            ctx, alarmId, intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_NO_CREATE
        ) ?: return
        (ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(pi)
    }

    @ReactMethod
    fun stopAlarm(alarmId: Int) {
        val ctx = reactContext
        ctx.startService(Intent(ctx, AlarmService::class.java).apply {
            action = AlarmService.ACTION_STOP
            putExtra("alarmId", alarmId)
        })
        clearRingingWindowFlags()
    }

    // 끄기/스누즈 후 잠금화면 위에 떠 있던 표시 정리 — 창 플래그만 지우면 setShowWhenLocked(true)가 남아
    // 끈 뒤에도 보안 잠금 위에 앱이 떠 있었다(1.6.2). MainActivity가 플래그·액티비티 속성을 함께 푼다.
    // (AlarmService의 ACTION_STOP/SNOOZE도 같은 함수를 부른다 — 두 번 불려도 무해)
    private fun clearRingingWindowFlags() {
        MainActivity.onRingingEnded()
    }

    /** 네이티브가 울리는 중이고 폰을 쓰는 중(화면 켜짐·잠금 풀림)인지 — JS가 Expo 보조 알림(+1/+2분)을 알림 줄에 올릴지 정한다(고친버그 47) */
    @ReactMethod
    fun isRingingInUse(promise: Promise) {
        promise.resolve(AlarmService.currentRinging != null && AlarmService.isPhoneInUse(reactContext))
    }

    // 현재 AlarmService가 울리고 있는 알람 정보 (앱 재시작/포그라운드 복귀 시 인앱 끄기 팝업 복구용)
    @ReactMethod
    fun getCurrentRinging(promise: Promise) {
        val info = AlarmService.currentRinging
        if (info == null) {
            promise.resolve(null)
            return
        }
        promise.resolve(Arguments.createMap().apply {
            putString("title", info.title)
            putString("body", info.body)
            putInt("alarmId", info.alarmId)
            putInt("baseAlarmId", info.baseAlarmId)
            putString("workDate", info.workDate) // 울림 카드의 근무일 날짜(1.6.3)
        })
    }

    /**
     * 네이티브 경로(알림 버튼·커버 화면)로 마지막에 끈 알람 기록을 한 번 읽고 지운다.
     * JS가 포그라운드 복귀 때 호출해, 앱이 죽어 있어 alarmStopped 이벤트를 못 받은 경우에도
     * Expo +1/+2분 재알림을 취소할 수 있게 한다. 오래된 기록(3분 초과)은 rep가 이미 울렸거나
     * 지나갔으므로 버린다.
     */
    @ReactMethod
    fun consumeLastStopped(promise: Promise) {
        val prefs = reactContext.getSharedPreferences(AlarmService.PREFS_STOPPED, Context.MODE_PRIVATE)
        val body = prefs.getString("body", null)
        val at = prefs.getLong("at", 0L)
        val baseAlarmId = prefs.getInt("baseAlarmId", -1)
        // 덮어쓴 앞 울림들의 알람 id(쉼표, verify-fix WARN-A)·끈 시각 — JS가 이번 회차 보조만 지운다(WARN-B)
        val baseAlarmIds = prefs.getString("baseAlarmIds", "") ?: ""
        if (body != null) prefs.edit().clear().apply()
        if (body == null || System.currentTimeMillis() - at > 3 * 60 * 1000L) {
            promise.resolve(null)
            return
        }
        promise.resolve(Arguments.createMap().apply {
            putString("body", body)
            putInt("baseAlarmId", baseAlarmId)
            putString("baseAlarmIds", baseAlarmIds)
            putDouble("at", at.toDouble())
        })
    }

    /** 마지막 스누즈 기록을 한 번 읽고 지운다(1.6.3) — consumeLastStopped와 같은 대체 경로. 3분 넘으면 보조 알림이 이미 지나갔다. */
    @ReactMethod
    fun consumeLastSnoozed(promise: Promise) {
        val prefs = reactContext.getSharedPreferences(AlarmService.PREFS_SNOOZED, Context.MODE_PRIVATE)
        val body = prefs.getString("body", null)
        val at = prefs.getLong("at", 0L)
        val baseAlarmId = prefs.getInt("baseAlarmId", -1)
        // 덮어쓴 앞 울림들의 알람 id(쉼표, verify-fix WARN-A)·끈 시각 — JS가 이번 회차 보조만 지운다(WARN-B)
        val baseAlarmIds = prefs.getString("baseAlarmIds", "") ?: ""
        if (body != null) prefs.edit().clear().apply()
        if (body == null || System.currentTimeMillis() - at > 3 * 60 * 1000L) {
            promise.resolve(null)
            return
        }
        promise.resolve(Arguments.createMap().apply {
            putString("body", body)
            putInt("baseAlarmId", baseAlarmId)
            putString("baseAlarmIds", baseAlarmIds)
            putDouble("at", at.toDouble())
        })
    }

    /**
     * 대기 중인 스누즈(1.6.3) — 없거나 울릴 때가 1분 넘게 지났으면(재부팅으로 예약이 사라진 경우 등) null.
     * JS rescheduleAll 끝(reconcileSnooze)이 바뀐 일정으로 판정하고, 시작 때 '한 번' 알람 자동 끄기도 이걸 본다.
     */
    @ReactMethod
    fun getPendingSnooze(promise: Promise) {
        val prefs = reactContext.getSharedPreferences(AlarmService.PREFS_SNOOZE, Context.MODE_PRIVATE)
        val triggerAt = prefs.getLong("triggerAt", 0L)
        if (triggerAt == 0L || triggerAt < System.currentTimeMillis() - 60_000L) {
            if (triggerAt != 0L) prefs.edit().clear().apply()
            promise.resolve(null)
            return
        }
        promise.resolve(Arguments.createMap().apply {
            putInt("baseAlarmId", prefs.getInt("baseAlarmId", -1))
            putString("workDate", prefs.getString("workDate", "") ?: "")
            putDouble("fireAt", prefs.getLong("fireAt", 0L).toDouble())
            putDouble("triggerAt", triggerAt.toDouble())
        })
    }

    /** 스누즈 예약(요청코드 9002)과 대기 기록을 지운다 — JS는 notifications/android.ts cancelSnooze 한 곳에서만 부른다. */
    @ReactMethod
    fun cancelSnooze() {
        cancelOne(AlarmIds.SNOOZE_REQUEST_CODE)
        AlarmService.clearPendingSnooze(reactContext)
    }

    // "다른 앱 위에 표시" 권한 — 화면이 켜진 채 잠금 해제 상태일 때 알람 끄기 팝업을
    // 백그라운드에서 띄우면 OneUI 등에서 몇 초 후 강제로 닫아버리는 문제 방지용
    @ReactMethod
    fun canDrawOverlays(promise: Promise) {
        val granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.M ||
            Settings.canDrawOverlays(reactContext)
        promise.resolve(granted)
    }

    @ReactMethod
    fun requestOverlayPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return
        val intent = Intent(
            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:${reactContext.packageName}")
        ).apply { flags = Intent.FLAG_ACTIVITY_NEW_TASK }
        reactContext.startActivity(intent)
    }

    /** Android 14+: 전체 화면 알림(잠금·화면 꺼짐 때 울림 화면을 띄우는 길) 허용 여부. 13 이하는 설치 때 자동 허용 → true */
    @ReactMethod
    fun canUseFullScreenIntent(promise: Promise) {
        val ok = if (Build.VERSION.SDK_INT >= 34) {
            try {
                (reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager).canUseFullScreenIntent()
            } catch (_: Exception) { true }
        } else true
        promise.resolve(ok)
    }

    // ── 배터리 최적화·알림 설정(1.6.2) — 세이람 1.2.3 MalloAlarmModule.kt에서 가져옴(isIgnoringBatteryOptimizations·
    //    openBatteryOptimizationSettings·openNotificationSettings). 배터리는 설정 화면 줄에서만 쓴다(시작·저장 때 안 띄움).

    /** 배터리 최적화에서 빠져 있는지(빠져 있어야 절전 중에도 울림 화면이 제때 뜬다). 6.0 미만은 늘 true */
    @ReactMethod
    fun isIgnoringBatteryOptimizations(promise: Promise) {
        val ok = if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) true
        else try {
            (reactContext.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager).isIgnoringBatteryOptimizations(reactContext.packageName)
        } catch (_: Exception) { true }
        promise.resolve(ok)
    }

    /**
     * 배터리 최적화 목록 화면을 연다(사용자가 교대알람을 찾아 "최적화 안 함"으로). 바로 묻는 창
     * (ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS)은 권한·Play 선언이 필요해 쓰지 않는다. 없는 기기는 앱 정보 화면.
     */
    @ReactMethod
    fun openBatteryOptimizationSettings() {
        var opened = false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                reactContext.startActivity(
                    Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply { flags = Intent.FLAG_ACTIVITY_NEW_TASK }
                )
                opened = true
            } catch (_: Exception) {}
        }
        if (!opened) openAppDetails()
    }

    /** 이 앱의 알림 설정 화면(알림 권한이 꺼져 있을 때 — 두 번 거부하면 시스템 창이 다시 안 뜬다). 없는 기기는 앱 정보 화면 */
    @ReactMethod
    fun openNotificationSettings() {
        try {
            reactContext.startActivity(
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, reactContext.packageName)
                    .apply { flags = Intent.FLAG_ACTIVITY_NEW_TASK }
            )
        } catch (_: Exception) { openAppDetails() }
    }

    private fun openAppDetails() {
        try {
            reactContext.startActivity(
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${reactContext.packageName}"))
                    .apply { flags = Intent.FLAG_ACTIVITY_NEW_TASK }
            )
        } catch (_: Exception) {}
    }

    /** Android 14+: 전체 화면 알림 허용 화면으로 보낸다(그 화면이 없는 기기는 앱 알림 설정으로) */
    @ReactMethod
    fun openFullScreenIntentSettings() {
        var opened = false
        if (Build.VERSION.SDK_INT >= 34) {
            try {
                reactContext.startActivity(
                    Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:${reactContext.packageName}"))
                        .apply { flags = Intent.FLAG_ACTIVITY_NEW_TASK }
                )
                opened = true
            } catch (_: Exception) {}
        }
        if (!opened) try {
            reactContext.startActivity(
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, reactContext.packageName)
                    .apply { flags = Intent.FLAG_ACTIVITY_NEW_TASK }
            )
        } catch (_: Exception) {}
    }

    @ReactMethod
    fun snoozeAlarm(alarmId: Int, title: String, body: String, volume: Double) {
        val ctx = reactContext
        ctx.startService(Intent(ctx, AlarmService::class.java).apply {
            action = AlarmService.ACTION_SNOOZE
            putExtra("alarmId", alarmId)
            putExtra(AlarmService.EXTRA_TITLE, title)
            putExtra(AlarmService.EXTRA_BODY, body)
            putExtra("volume", volume.toFloat())
        })
        clearRingingWindowFlags()
    }
}
