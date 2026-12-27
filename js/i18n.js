/* ==========================================================================
   OpticReset — Part 3A: Localization, Voice Script Brain & Call-Name Engine
   File: js/i18n.js
   Exposes: window.OpticI18n
   Strict Purity: 100% Pure Global English ('en') & 100% Pure Calm Hindi ('hi')
   ========================================================================== */
(function (global) {
  'use strict';

  var DEFAULT_LANG = 'en';
  var SUPPORTED_LANGS = ['en', 'hi'];
  var currentLang = DEFAULT_LANG;

  /* Keys that intentionally contain trusted static inline markup in index.html */
  var TRUSTED_HTML_KEYS = {
    trust_strip_full: true,
    wellness_notice: true
  };

  /* Anti-repetition tracker so voice assistant never repeats the exact same phrasing twice in a row */
  var lastPoolIndex = Object.create(null);

  /* ------------------------------------------------------------------------
     1. UI DICTIONARY (100% PURE ENGLISH & 100% PURE HINDI)
     ------------------------------------------------------------------------ */
  var UI = {
    en: {
      /* Splash & Offline */
      splash_calibrating: 'Calibrating visual space...',
      splash_checking_net: 'Verifying live connection...',
      splash_offline_warn: 'Connection required to continue',
      offline_title: 'Internet Connection Required',
      offline_desc: 'OpticReset requires an active internet connection to run guided visual sessions and voice assistance. Please reconnect and try again.',
      offline_retry: 'Check Connection & Retry',
      offline_checking: 'Checking connection...',

      /* Onboarding */
      onboard_badge: 'Personal Visual Wellness',
      onboard_title: "Let's personalize your eye relief guide",
      onboard_subtitle: 'No account or password needed. Your name and progress stay privately on your device.',
      onboard_name_label: 'What is your name?',
      onboard_name_placeholder: 'e.g. Rohan',
      onboard_callname_label: 'How should your voice assistant address you?',
      onboard_callname_placeholder: 'Pick a suggestion below or type your own',
      onboard_cta: 'Begin My Personal Space',

      /* Trust Badges & Common */
      trust_strip_short: 'No Sign-up • No Tracking • 100% On-Device',
      trust_strip_full: '<span class="trust-dot"></span>No Sign-up • No Tracking • 100% On-Device',
      badge_free: 'Free',
      voice_on: 'Voice On',
      voice_off: 'Muted',
      btn_back: 'Back',
      btn_exit: 'Exit',
      btn_cancel: 'Cancel',
      btn_back_home: 'Return to Home',
      nav_home: 'Home',
      nav_history: 'History',
      nav_settings: 'Settings',

      /* Home Screen */
      home_greeting_default: 'Give your eyes a calm reset',
      home_sub_default: 'Choose a 2-minute guided eye relief or check your screen fatigue right now.',
      greeting_morning: 'Good morning, {callName}',
      greeting_afternoon: 'Good afternoon, {callName}',
      greeting_evening: 'Good evening, {callName}',
      greeting_night: 'Take it easy tonight, {callName}',
      home_sub_returning_fresh: 'Your last visual check looked strong ({score}%). Keep your eye muscles relaxed through the day.',
      home_sub_returning_strain: 'Your last check showed screen strain ({score}%). A calm 2-minute reset right now will help.',
      home_sub_returning_relief: 'Nice consistency — you have completed {count} eye resets so far. Ready for your next check?',
      home_relief_tag: 'Daily Relief • 2 Min',
      home_relief_title: '2-Minute Guided Eye Relief',
      home_relief_desc: 'Infinity orbit tracking, slow blink sync, near-far focus shift, and 20-20-20 dark rest with a calm voice guide.',
      home_select_mode: 'Select Session Mode',
      mode_office_short: 'Office / Study',
      mode_gamer_short: 'Gamer Reflex',
      mode_night_short: 'Night Wind-Down',
      mode_office_full: 'Office & Study Reset',
      mode_gamer_full: 'Gamer Reflex Reset',
      mode_night_full: 'Late-Night Wind-Down',
      mode_instant: 'Instant',
      mode_sponsor_free: 'Ad-Supported',
      home_relief_cta: 'Start 2-Minute Eye Relief',
      home_test_tag: 'Quick Check • 20 Sec',
      home_test_title: '20-Second Fatigue Check',
      home_test_desc: 'Spot the subtle shade difference across adaptive grids to measure your visual freshness score and compare with your last check.',
      home_test_feat_1: 'Before vs After Tracking',
      home_test_feat_2: 'Shareable Score Card',
      home_test_cta: 'Check My Eye Freshness',

      /* Post-First-Session Notification Prompt */
      notif_prompt_title: 'Want gentle daily eye reminders at your best hours?',
      notif_prompt_desc: 'We learn when you naturally take screen breaks and send 3 to 5 friendly reminders — pausing automatically if you are busy.',
      notif_prompt_enable: 'Enable Reminders',
      notif_prompt_later: 'Not Now',

      /* Home Snapshot & Stats */
      home_snapshot_title: 'Your Relief Pulse',
      home_view_history: 'Full History',
      stat_streak: 'Daily Streak',
      stat_today_reliefs: "Today's Reliefs",
      stat_last_score: 'Last Freshness',
      streak_unit_short: '{n}d',
      streak_days_singular: '1 Day',
      streak_days_plural: '{n} Days',

      /* Ads & Affiliates */
      ad_label: 'Advertisement',
      ad_placeholder_home_title: 'Eye-Safe Free Access',
      ad_placeholder_home_sub: 'OpticReset stays 100% free with zero ads inside active visual exercises.',
      ad_placeholder_result_title: 'Sponsored Wellness Space',
      ad_placeholder_result_sub: 'Clean partner placement — never interrupts your guided eye relief.',
      ad_placeholder_unlock_title: 'Supporting Free Eye-Care Access',
      ad_placeholder_unlock_sub: 'Your specialized session unlocks automatically in a moment.',
      affiliate_eyebrow: 'Tools That Help Between Sessions',
      affiliate_disclosure: 'Partner Picks',
      aff_item1_title: 'Anti-Glare Blue-Light Glasses',
      aff_item1_sub: 'Reduces harsh LED glare during long desk or study sessions.',
      aff_item2_title: 'Preservative-Free Lubricating Drops',
      aff_item2_sub: 'Soothes persistent dry eyes between guided blink resets.',
      aff_item3_title: 'Asymmetric Monitor Light Bar',
      aff_item3_sub: 'Illuminates your desk without casting reflections onto your screen.',
      aff_cta_view: 'Explore',

      /* Science & SEO FAQ */
      science_heading: 'Why a 2-Minute Visual Reset Works',
      science_intro: 'Built around established ergonomic and visual relaxation principles to ease everyday digital screen strain.',
      science_card1_title: 'Restores Natural Blink Rate',
      science_card1_desc: 'Staring at screens drops your blink rate by over 60%, evaporating tear film. Slow Blink Sync gently rehydrates dry eyes.',
      science_card2_title: 'Relaxes Focusing Muscles',
      science_card2_desc: 'Recommended by eye-care specialists, shifting focus away from close screens and resting in darkness releases ciliary muscle tension.',
      science_card3_title: 'Smooth Ocular Mobility',
      science_card3_desc: 'Following a slow Figure-8 infinity orb stretches all six extraocular muscles locked in a single narrow screen focal plane.',
      faq_heading: 'Frequently Asked Questions',
      faq_q1: 'How often should I do the 2-minute eye relief session?',
      faq_a1: 'Most desk workers, students, and gamers benefit from 2 to 4 short sessions throughout the day — especially during midday screen fatigue and before winding down at night.',
      faq_q2: 'Is the 20-second Fatigue Check a medical eye exam?',
      faq_a2: 'No. It is a wellness self-check that tracks visual contrast response and reaction speed to help you notice screen tiredness. Always consult a licensed optometrist for medical concerns.',
      faq_q3: 'Why is OpticReset dark-themed with soft emerald accents?',
      faq_a3: 'Bright white backgrounds intensify glare on already strained eyes. Deep charcoal (#0B0F14) and calm emerald tones minimize visual harshness while guiding smooth eye movement.',
      faq_q4: 'Is my name or eye check history uploaded to any server?',
      faq_a4: 'Never. Your name, assistant preference, streaks, and check history remain strictly inside your own device storage, with optional manual JSON backup whenever you want.',

      /* Footer & Trust Labels */
      wellness_notice: '<strong>Wellness Notice:</strong> OpticReset is a digital visual relaxation and screen-break tool. It does not diagnose, treat, cure, or replace advice from a qualified eye-care professional.',
      trust_about: 'About OpticReset',
      trust_science: 'Science & Method',
      trust_privacy: 'Privacy Policy',
      trust_terms: 'Terms of Use',
      trust_contact: 'Contact',
      footer_tagline: 'Calm Vision for Screen Lives',

      /* Prep Screen & Countdown */
      prep_listening: 'Assistant is guiding you...',
      prep_ready_label: 'Ready when you are',
      prep_muted_label: 'Voice muted — read calmly and begin',
      prep_wait_btn: 'Listening to Guide...',
      prep_begin_now: 'Begin',
      prep_hint: 'Button activates automatically as soon as the instruction finishes.',
      prep_hint_ready: 'Tap Begin to start the calm 3-2-1 countdown.',
      prep_test_badge: '20-Second Fatigue Check',
      prep_test_title: 'Check Your Visual Freshness',
      prep_recheck_badge: 'Post-Relief Re-Check',
      prep_recheck_title: 'Measure Your Post-Reset Clarity',
      prep_relief_badge: '2-Minute Guided Eye Relief',
      prep_relief_title: 'Prepare Your Gaze',
      countdown_ready: 'Starting...',

      /* Active Test Stage */
      hud_level: 'Level',
      hud_time: 'Time',
      hud_accuracy: 'Accuracy',
      test_tap_odd: 'Tap the single tile with a slightly different shade',
      test_hit: 'Sharp eye',
      test_miss: 'Look closely',
      test_status_sharp: 'Crisp & Rested',
      test_status_fresh: 'Fresh Vision',
      test_status_mild: 'Mild Screen Strain',
      test_status_strained: 'High Screen Fatigue',

      /* Active Relief Stage */
      next_phase: 'Next Phase',
      step_1_title: 'Infinity Orbit',
      step_1_cue: 'Keep your head still — follow the soft light with your eyes',
      step_2_title: 'Slow Blink Sync',
      step_2_cue: 'Gently close and open your eyes in rhythm with the circle',
      step_3_title: 'Near-Far Focus Shift',
      step_3_cue: 'Shift your gaze between the center dot and a distant point',
      step_4_title: '20-20-20 Dark Rest',
      step_4_cue: 'Close your eyes completely — a soft bell will chime when done',
      relief_cue_blink_close: 'Gently close your eyes...',
      relief_cue_blink_open: 'Softly open and relax...',
      relief_cue_focus_near: 'Focus softly on the center dot',
      relief_cue_focus_far: 'Look at a distant object across the room',
      relief_cue_dark_rest: 'Eyes closed • Resting in darkness',

      /* Results & Comparisons */
      result_pill_check: 'Screen Freshness Report',
      result_pill_relief: 'Eye Relief Summary',
      ba_tag: 'Before vs After Relief',
      ba_improved: '+{delta}% fresher after your 2-minute reset',
      ba_steady: 'Freshness held steady at {score}% after your reset',
      ba_dipped: '{score}% after reset — your eyes may need a longer screen break',
      delta_first: 'Baseline saved for future comparisons',
      delta_up: '+{delta}% higher than your last check',
      delta_down: '-{delta}% lower than your last check',
      delta_same: 'Consistent with your last check',
      result_level_reached: 'Level Reached',
      result_avg_speed: 'Avg Response',
      assistant_insight_label: 'Assistant Insight',
      result_cta_relief: 'Start 2-Minute Eye Relief Now',
      btn_share_score: 'Share Score Card',
      btn_download_card: 'Save PNG',
      btn_recheck: 'Check Again',
      relief_done_title: 'Eye Reset Complete',
      relief_done_meta_tpl: '{mode} • 2 Minutes',
      relief_streak_label: 'Active Streak:',
      relief_cta_recheck: 'Re-Check Eye Freshness (20s)',

      /* Share Card PNG */
      share_title: 'Screen Freshness Check',
      share_subtitle: '20-Second Visual Contrast & Response',
      share_level: 'LEVEL',
      share_speed: 'RESPONSE',
      share_accuracy: 'ACCURACY',
      share_footer: 'Check your own eyes free at OpticReset',
      share_text: 'My eyes scored {score}% fresh (Level {level}) on OpticReset. Check your screen fatigue in 20 seconds!',

      /* History Tab */
      history_title: 'Your Eye Wellness History',
      history_subtitle: 'Track how screen hours and 2-minute resets impact your daily visual freshness.',
      hist_stat_reliefs: 'Total Reliefs',
      hist_stat_avg: 'Avg Freshness',
      hist_stat_streak: 'Current Streak',
      hist_chart_title: '7-Day Visual Freshness Trend',
      hist_chart_note: '0–100% Scale',
      hist_chart_empty: 'Complete a 20-second check to plot your 7-day trend',
      hist_filter_all: 'All Activity',
      hist_filter_tests: 'Fatigue Checks',
      hist_filter_reliefs: 'Eye Reliefs',
      hist_empty_title: 'No sessions recorded yet',
      hist_empty_desc: 'Complete your first 20-second check or 2-minute relief to build your personal progress timeline.',
      hist_type_test: '20s Fatigue Check',
      hist_type_relief: 'Eye Relief',
      hist_completed: 'Completed',
      hist_ba_tag: 'Post-Relief {sign}{delta}%',
      hist_level_short: 'Lvl {level}',
      hist_today: 'Today',
      hist_yesterday: 'Yesterday',

      /* Settings Tab */
      settings_title: 'Settings & Personalization',
      settings_subtitle: 'Customize how OpticReset speaks to you, reminds you, and stores your local history.',
      set_profile_title: 'Your Profile & Address Style',
      set_save_profile: 'Save Profile',
      set_audio_title: 'Language & Voice Assistant',
      set_lang_label: 'App & Voice Language',
      set_lang_desc: 'Switches all screens, voice guidance, and reminders cleanly.',
      set_voice_label: 'Voice Guidance',
      set_voice_desc: 'Calm spoken instructions, 3-2-1 countdown, and score insights.',
      set_chime_label: 'Singing Bowl Bell Chime',
      set_chime_desc: 'Soft chime for step shifts and ending the 20-second dark rest.',
      set_test_voice: 'Preview Voice & Bell Chime',
      set_notif_title: 'Smart Friendly Reminders',
      set_notif_intro: 'Sends 3 to 5 friendly reminders per day tuned to your most active hours. Automatically pauses after 2 unopened alerts and respects quiet hours (10:30 PM – 8:30 AM).',
      set_notif_enable_label: 'Enable Smart Reminders',
      set_notif_enable_desc: 'Adapts to your opening habits automatically.',
      set_morning_label: 'Morning Anchor Time',
      set_peak_hours_label: 'Learned Peak Opening Hours:',
      set_peak_learning: 'Learning your daily pattern...',
      set_test_notif: 'Send Sample Friendly Notification',
      notif_status_on: 'Active',
      notif_status_off: 'Off',
      notif_status_paused: 'Paused (Cooldown)',
      notif_status_blocked: 'Blocked',
      notif_cooldown_active: 'Paused after 2 unopened reminders — will resume gently later.',
      notif_cooldown_normal: 'Active • 3–5 friendly slots spaced at least 3 hours apart.',
      set_data_title: 'Local Privacy & Backup',
      set_data_desc: 'All data lives only in this browser. Export a backup file anytime to move your history to another device.',
      set_export: 'Export JSON Backup',
      set_import: 'Import Backup',
      set_reset_all: 'Clear All Local Data & Reset',
      set_trust_title: 'About & Legal',

      /* Modals */
      unlock_badge: 'Free Ad-Supported Mode',
      unlock_preparing: 'Preparing',
      unlock_desc: 'OpticReset stays 100% free with zero ads inside your exercise screen thanks to this brief sponsor pause.',
      unlock_continue: 'Continue to Session',
      unlock_counting: 'Unlocking in {sec}s...',
      unlock_ready: 'Ready — tap Continue to begin',
      confirm_reset_title: 'Reset OpticReset?',
      confirm_reset_msg: 'This will permanently erase your local profile, streaks, and eye check history from this device.',
      confirm_reset_yes: 'Yes, Reset All',

      /* Toasts */
      toast_profile_saved: 'Profile updated cleanly.',
      toast_name_required: 'Please enter your name to continue.',
      toast_backup_exported: 'Backup file downloaded to your device.',
      toast_backup_imported: 'Backup restored successfully.',
      toast_backup_invalid: 'Could not read that backup file. Please choose a valid OpticReset JSON file.',
      toast_reset_done: 'All local data cleared.',
      toast_notif_enabled: 'Smart reminders enabled for your best hours.',
      toast_notif_denied: 'Notification permission was blocked in browser settings.',
      toast_notif_unsupported: 'Notifications are not supported in this browser.',
      toast_notif_sample_sent: 'Friendly reminder preview sent.',
      toast_card_saved: 'Score card PNG saved.',
      toast_card_shared: 'Score card shared.',
      toast_share_copied: 'Score summary copied to clipboard.',
      toast_offline_still: 'Still offline — please enable mobile data or Wi-Fi.',
      toast_online_restored: 'Connection restored.'
    },

    hi: {
      /* स्प्लैश और ऑफलाइन */
      splash_calibrating: 'आपकी आँखों के लिए शांत स्थान तैयार हो रहा है...',
      splash_checking_net: 'इंटरनेट कनेक्शन जाँचा जा रहा है...',
      splash_offline_warn: 'आगे बढ़ने के लिए इंटरनेट आवश्यक है',
      offline_title: 'इंटरनेट कनेक्शन आवश्यक है',
      offline_desc: 'गाइडेड नेत्र विश्राम सत्र और आवाज़ सहायक चलाने के लिए सक्रिय इंटरनेट कनेक्शन ज़रूरी है। कृपया इंटरनेट चालू करें और पुनः प्रयास करें।',
      offline_retry: 'कनेक्शन जाँचें और पुनः प्रयास करें',
      offline_checking: 'कनेक्शन जाँचा जा रहा है...',

      /* ऑनबोर्डिंग */
      onboard_badge: 'व्यक्तिगत नेत्र विश्राम',
      onboard_title: 'आइए आपके नेत्र सहायक को व्यक्तिगत बनाएँ',
      onboard_subtitle: 'किसी खाते या पासवर्ड की आवश्यकता नहीं है। आपका नाम और प्रगति पूरी तरह आपके ही उपकरण में सुरक्षित रहती है।',
      onboard_name_label: 'आपका शुभ नाम क्या है?',
      onboard_name_placeholder: 'जैसे: रोहन',
      onboard_callname_label: 'आवाज़ सहायक आपको किस नाम से संबोधित करे?',
      onboard_callname_placeholder: 'नीचे दिए सुझावों में से चुनें या स्वयं लिखें',
      onboard_cta: 'मेरा व्यक्तिगत स्थान शुरू करें',

      /* भरोसा बैज और सामान्य बटन */
      trust_strip_short: 'कोई साइन-अप नहीं • कोई ट्रैकिंग नहीं • १००% निजी',
      trust_strip_full: '<span class="trust-dot"></span>कोई साइन-अप नहीं • कोई ट्रैकिंग नहीं • पूर्णतः आपके उपकरण में',
      badge_free: 'निःशुल्क',
      voice_on: 'आवाज़ चालू',
      voice_off: 'मौन',
      btn_back: 'वापस',
      btn_exit: 'बाहर निकलें',
      btn_cancel: 'रद्द करें',
      btn_back_home: 'मुख्य पृष्ठ पर लौटें',
      nav_home: 'मुख्य',
      nav_history: 'इतिहास',
      nav_settings: 'सेटिंग्स',

      /* मुख्य पृष्ठ */
      home_greeting_default: 'अपनी आँखों को शांत विश्राम दें',
      home_sub_default: 'अभी 2 मिनट का नेत्र विश्राम चुनें या अपनी आँखों की ताज़गी जाँचें।',
      greeting_morning: 'सुप्रभात, {callName}',
      greeting_afternoon: 'नमस्कार, {callName}',
      greeting_evening: 'शुभ संध्या, {callName}',
      greeting_night: 'रात्रि में आँखों को आराम दें, {callName}',
      home_sub_returning_fresh: 'आपकी पिछली जाँच बहुत अच्छी रही ({score}%)। दिन भर आँखों की मांसपेशियों को इसी तरह तरोताज़ा रखें।',
      home_sub_returning_strain: 'पिछली जाँच में आँखों पर थकान के संकेत थे ({score}%)। अभी 2 मिनट का शांत विश्राम लाभकारी रहेगा।',
      home_sub_returning_relief: 'शानदार निरंतरता — आपने अब तक {count} नेत्र विश्राम सत्र पूरे किए हैं। क्या अगली जाँच के लिए तैयार हैं?',
      home_relief_tag: 'दैनिक विश्राम • 2 मिनट',
      home_relief_title: '2-मिनट गाइडेड नेत्र विश्राम',
      home_relief_desc: 'अनंत गति अभ्यास, धीमी पलक ताल, निकट-दूर दृष्टि अभ्यास और 20-20-20 अंधकार विश्राम — शांत आवाज़ मार्गदर्शन के साथ।',
      home_select_mode: 'सत्र का प्रकार चुनें',
      mode_office_short: 'कार्यालय / अध्ययन',
      mode_gamer_short: 'गेमिंग फोकस',
      mode_night_short: 'रात्रि विश्राम',
      mode_office_full: 'कार्यालय एवं अध्ययन विश्राम',
      mode_gamer_full: 'गेमिंग फोकस विश्राम',
      mode_night_full: 'रात्रि शांत विश्राम',
      mode_instant: 'तुरंत',
      mode_sponsor_free: 'विज्ञापन समर्थित',
      home_relief_cta: '2-मिनट नेत्र विश्राम शुरू करें',
      home_test_tag: 'त्वरित जाँच • 20 सेकंड',
      home_test_title: '20-सेकंड नेत्र थकान जाँच',
      home_test_desc: 'रंग के सूक्ष्म अंतर को पहचानकर अपनी आँखों की वर्तमान ताज़गी नापें और पिछली जाँच से सटीक तुलना देखें।',
      home_test_feat_1: 'विश्राम से पहले व बाद की तुलना',
      home_test_feat_2: 'साझा करने योग्य स्कोर कार्ड',
      home_test_cta: 'आँखों की ताज़गी जाँचें',

      /* प्रथम सत्र के बाद सूचना कार्ड */
      notif_prompt_title: 'क्या अपने सबसे सक्रिय समय पर सौम्य नेत्र स्मरण चाहेंगे?',
      notif_prompt_desc: 'हम आपके उपयोग के समय को समझकर दिन में 3 से 5 मित्रवत संदेश भेजते हैं — व्यस्त होने पर यह स्वतः रुक जाता है।',
      notif_prompt_enable: 'स्मरण चालू करें',
      notif_prompt_later: 'अभी नहीं',

      /* मुख्य डैशबोर्ड सारांश */
      home_snapshot_title: 'आपका दैनिक नेत्र सारांश',
      home_view_history: 'पूरा इतिहास',
      stat_streak: 'दैनिक क्रम',
      stat_today_reliefs: 'आज के विश्राम',
      stat_last_score: 'अंतिम ताज़गी',
      streak_unit_short: '{n} दिन',
      streak_days_singular: '1 दिन',
      streak_days_plural: '{n} दिन',

      /* विज्ञापन एवं सहयोगी सुझाव */
      ad_label: 'विज्ञापन',
      ad_placeholder_home_title: 'पूर्णतः निःशुल्क नेत्र विश्राम',
      ad_placeholder_home_sub: 'अभ्यास और जाँच के दौरान स्क्रीन पर कोई भी विज्ञापन नहीं दिखाया जाता।',
      ad_placeholder_result_title: 'प्रायोजित स्थान',
      ad_placeholder_result_sub: 'संतुलित विज्ञापन व्यवस्था — आपके नेत्र विश्राम में कभी बाधा नहीं।',
      ad_placeholder_unlock_title: 'निःशुल्क सेवा को सहयोग',
      ad_placeholder_unlock_sub: 'आपका विशेष सत्र कुछ ही क्षणों में स्वतः खुल जाएगा।',
      affiliate_eyebrow: 'सत्रों के बीच आँखों की देखभाल के सहायक साधन',
      affiliate_disclosure: 'सहयोगी सुझाव',
      aff_item1_title: 'एंटी-ग्लेयर ब्लू-लाइट चश्मा',
      aff_item1_sub: 'लंबे समय तक पढ़ाई या कार्य के दौरान स्क्रीन की चमक कम करने में सहायक।',
      aff_item2_title: 'आँखों की नमी हेतु सौम्य आई-ड्रॉप',
      aff_item2_sub: 'अधिक सूखेपन की स्थिति में पलकों के अभ्यास के साथ अतिरिक्त आराम।',
      aff_item3_title: 'मॉनिटर डेस्क लाइट बार',
      aff_item3_sub: 'स्क्रीन पर प्रतिबिंब डाले बिना कार्य-मेज़ को संतुलित प्रकाश देता है।',
      aff_cta_view: 'देखें',

      /* विज्ञान एवं सामान्य प्रश्न */
      science_heading: '2 मिनट का दृश्य विश्राम क्यों असरदार है',
      science_intro: 'दैनिक डिजिटल स्क्रीन के तनाव को हल्का करने के लिए प्रमाणित दृश्य विश्राम सिद्धांतों पर आधारित।',
      science_card1_title: 'प्राकृतिक पलक दर को पुनः संतुलित करे',
      science_card1_desc: 'लगातार स्क्रीन देखने से पलक झपकने की दर 60% से अधिक घट जाती है। धीमी पलक ताल सूखी आँखों में नमी लौटाती है।',
      science_card2_title: 'फोकस मांसपेशियों को विश्राम',
      science_card2_desc: 'नेत्र विशेषज्ञों द्वारा सुझाए गए 20-20-20 नियम और अंधकार विश्राम से आँखों की जकड़न तुरंत हल्की होती है।',
      science_card3_title: 'छह नेत्र मांसपेशियों की सहज गति',
      science_card3_desc: 'धीमी अनंत आकृति का अनुसरण करने से एक ही बिंदु पर अटकी आँखों की सभी छह मांसपेशियाँ लचीली बनती हैं।',
      faq_heading: 'अक्सर पूछे जाने वाले प्रश्न',
      faq_q1: 'मुझे 2 मिनट का नेत्र विश्राम दिन में कितनी बार करना चाहिए?',
      faq_a1: 'अधिकांश विद्यार्थियों, कार्यालय कर्मियों और स्क्रीन उपयोगकर्ताओं को दिन में 2 से 4 छोटे सत्रों से स्पष्ट आराम मिलता है — विशेषकर दोपहर की थकान और रात के समय।',
      faq_q2: 'क्या 20 सेकंड की थकान जाँच कोई चिकित्सीय परीक्षण है?',
      faq_a2: 'नहीं। यह केवल स्क्रीन की थकान और दृश्य प्रतिक्रिया समझने का एक दैनिक स्व-आकलन है। किसी भी चिकित्सीय समस्या के लिए योग्य नेत्र चिकित्सक से परामर्श लें।',
      faq_q3: 'इसका स्वरूप गहरा काला और सौम्य हरा क्यों रखा गया है?',
      faq_a3: 'थकी हुई आँखों को तेज़ सफ़ेद रोशनी चुभती है। गहरा चारकोल रंग और सौम्य हरा प्रकाश आँखों की नसों को बिना चुभन के आराम देता है।',
      faq_q4: 'क्या मेरा नाम या जाँच का इतिहास किसी सर्वर पर भेजा जाता है?',
      faq_a4: 'बिल्कुल नहीं। आपका नाम, सहायक की पसंद, दैनिक क्रम और पूरा इतिहास केवल आपके अपने उपकरण में सुरक्षित रहता है।',

      /* फुटर व भरोसा सूचना */
      wellness_notice: '<strong>स्वास्थ्य सूचना:</strong> ऑप्टिक रीसेट एक डिजिटल दृश्य विश्राम और स्क्रीन-ब्रेक साधन है। यह किसी रोग का निदान या उपचार नहीं करता और न ही योग्य नेत्र चिकित्सक के परामर्श का विकल्प है।',
      trust_about: 'हमारे बारे में',
      trust_science: 'विज्ञान एवं विधि',
      trust_privacy: 'गोपनीयता नीति',
      trust_terms: 'उपयोग की शर्तें',
      trust_contact: 'संपर्क करें',
      footer_tagline: 'स्क्रीन जीवन के लिए शांत दृष्टि',

      /* तैयारी स्क्रीन एवं उलटी गिनती */
      prep_listening: 'सहायक आपको मार्गदर्शन दे रहा है...',
      prep_ready_label: 'जब आप तैयार हों, शुरू करें',
      prep_muted_label: 'आवाज़ बंद है — शांत मन से पढ़कर शुरू करें',
      prep_wait_btn: 'मार्गदर्शन सुनें...',
      prep_begin_now: 'शुरू करें',
      prep_hint: 'निर्देश पूरा होते ही यह बटन अपने आप सक्रिय हो जाएगा।',
      prep_hint_ready: 'शांत 3-2-1 गिनती के साथ प्रारंभ करने के लिए शुरू करें दबाएँ।',
      prep_test_badge: '20-सेकंड थकान जाँच',
      prep_test_title: 'आँखों की ताज़गी जाँचें',
      prep_recheck_badge: 'विश्राम के बाद पुनः जाँच',
      prep_recheck_title: 'विश्राम के बाद अपनी स्पष्टता नापें',
      prep_relief_badge: '2-मिनट गाइडेड नेत्र विश्राम',
      prep_relief_title: 'अपनी दृष्टि को तैयार करें',
      countdown_ready: 'प्रारंभ हो रहा है...',

      /* सक्रिय जाँच स्टेज */
      hud_level: 'स्तर',
      hud_time: 'समय',
      hud_accuracy: 'सटीकता',
      test_tap_odd: 'उस एक बॉक्स को चुनें जिसका रंग हल्का सा अलग है',
      test_hit: 'सटीक दृष्टि',
      test_miss: 'ध्यान से देखें',
      test_status_sharp: 'अत्यंत ताज़ा व स्पष्ट',
      test_status_fresh: 'ताज़ा दृष्टि',
      test_status_mild: 'हल्की स्क्रीन थकान',
      test_status_strained: 'अधिक स्क्रीन तनाव',

      /* सक्रिय नेत्र विश्राम स्टेज */
      next_phase: 'अगला चरण',
      step_1_title: 'अनंत गति अभ्यास',
      step_1_cue: 'सिर स्थिर रखें — केवल आँखों से सौम्य प्रकाश का अनुसरण करें',
      step_2_title: 'धीमी पलक ताल',
      step_2_cue: 'घेरे की शांत गति के साथ धीरे-धीरे पलकें बंद करें और खोलें',
      step_3_title: 'निकट-दूर दृष्टि बदलाव',
      step_3_cue: 'हर मधुर घंटी पर केंद्र बिंदु और कमरे में दूर किसी वस्तु पर ध्यान ले जाएँ',
      step_4_title: '20-20-20 अंधकार विश्राम',
      step_4_cue: 'आँखें पूरी तरह बंद रखें — समय पूरा होने पर मधुर घंटी बजेगी',
      relief_cue_blink_close: 'धीरे से पलकें बंद करें...',
      relief_cue_blink_open: 'सौम्यता से आँखें खोलें...',
      relief_cue_focus_near: 'केंद्र के सौम्य बिंदु पर ध्यान दें',
      relief_cue_focus_far: 'कमरे में दूर किसी वस्तु को देखें',
      relief_cue_dark_rest: 'आँखें बंद • गहरे अंधकार में विश्राम',

      /* परिणाम एवं तुलना */
      result_pill_check: 'नेत्र ताज़गी विवरण',
      result_pill_relief: 'नेत्र विश्राम सारांश',
      ba_tag: 'विश्राम से पहले बनाम बाद में',
      ba_improved: '2 मिनट के विश्राम के बाद आँखें +{delta}% अधिक ताज़ा हुईं',
      ba_steady: 'विश्राम के बाद आपकी ताज़गी {score}% पर स्थिर और संतुलित रही',
      ba_dipped: 'विश्राम के बाद {score}% — संभवतः आँखों को थोड़े लंबे आराम की ज़रूरत है',
      delta_first: 'भविष्य की तुलना के लिए प्रथम आधार स्कोर सुरक्षित किया गया',
      delta_up: 'पिछली जाँच से +{delta}% बेहतर',
      delta_down: 'पिछली जाँच से -{delta}% कम',
      delta_same: 'पिछली जाँच के समान संतुलित',
      result_level_reached: 'प्राप्त स्तर',
      result_avg_speed: 'औसत गति',
      assistant_insight_label: 'सहायक का विश्लेषण',
      result_cta_relief: 'अभी 2-मिनट नेत्र विश्राम शुरू करें',
      btn_share_score: 'स्कोर कार्ड साझा करें',
      btn_download_card: 'चित्र सहेजें',
      btn_recheck: 'फिर से जाँचें',
      relief_done_title: 'नेत्र विश्राम पूर्ण हुआ',
      relief_done_meta_tpl: '{mode} • 2 मिनट',
      relief_streak_label: 'सक्रिय क्रम:',
      relief_cta_recheck: 'आँखों की ताज़गी फिर से जाँचें (20 सेकंड)',

      /* शेयर कार्ड */
      share_title: 'नेत्र ताज़गी जाँच',
      share_subtitle: '20-सेकंड दृश्य स्पष्टता व प्रतिक्रिया',
      share_level: 'स्तर',
      share_speed: 'प्रतिक्रिया',
      share_accuracy: 'सटीकता',
      share_footer: 'अपनी आँखों की निःशुल्क जाँच करें — ऑप्टिक रीसेट',
      share_text: 'ऑप्टिक रीसेट पर मेरी आँखों की ताज़गी {score}% (स्तर {level}) रही। आप भी 20 सेकंड में अपनी आँखें जाँचें!',

      /* इतिहास टैब */
      history_title: 'आपका नेत्र स्वास्थ्य इतिहास',
      history_subtitle: 'देखें कि स्क्रीन के घंटे और 2 मिनट के विश्राम आपकी दैनिक ताज़गी को कैसे बेहतर बनाते हैं।',
      hist_stat_reliefs: 'कुल विश्राम',
      hist_stat_avg: 'औसत ताज़गी',
      hist_stat_streak: 'वर्तमान क्रम',
      hist_chart_title: 'पिछले 7 दिनों का नेत्र ताज़गी रुझान',
      hist_chart_note: '0–100% पैमाना',
      hist_chart_empty: '7 दिनों का ग्राफ़ देखने के लिए अपनी पहली 20 सेकंड की जाँच पूरी करें',
      hist_filter_all: 'सभी गतिविधियाँ',
      hist_filter_tests: 'थकान जाँच',
      hist_filter_reliefs: 'नेत्र विश्राम',
      hist_empty_title: 'अभी कोई सत्र दर्ज नहीं है',
      hist_empty_desc: 'अपनी प्रगति समयरेखा बनाने के लिए पहली 20 सेकंड की जाँच या 2 मिनट का विश्राम पूरा करें।',
      hist_type_test: '20 सेकंड थकान जाँच',
      hist_type_relief: 'नेत्र विश्राम',
      hist_completed: 'पूर्ण',
      hist_ba_tag: 'विश्राम उपरांत {sign}{delta}%',
      hist_level_short: 'स्तर {level}',
      hist_today: 'आज',
      hist_yesterday: 'कल',

      /* सेटिंग्स टैब */
      settings_title: 'सेटिंग्स एवं निजीकरण',
      settings_subtitle: 'तय करें कि ऑप्टिक रीसेट आपसे कैसे बात करे, कब स्मरण कराए और आपका इतिहास कैसे सहेजे।',
      set_profile_title: 'आपकी प्रोफ़ाइल और संबोधन शैली',
      set_save_profile: 'प्रोफ़ाइल सहेजें',
      set_audio_title: 'भाषा एवं आवाज़ सहायक',
      set_lang_label: 'ऐप और आवाज़ की भाषा',
      set_lang_desc: 'सभी स्क्रीन, आवाज़ मार्गदर्शन और स्मरण संदेश शुद्ध भाषा में बदलते हैं।',
      set_voice_label: 'आवाज़ मार्गदर्शन',
      set_voice_desc: 'शांत मौखिक निर्देश, 3-2-1 गिनती और स्कोर का विश्लेषण।',
      set_chime_label: 'मधुर घंटी ध्वनि',
      set_chime_desc: 'चरण बदलने और 20 सेकंड का अंधकार विश्राम पूरा होने पर सौम्य घंटी।',
      set_test_voice: 'आवाज़ और घंटी का नमूना सुनें',
      set_notif_title: 'स्मार्ट मित्रवत स्मरण संदेश',
      set_notif_intro: 'आपके सबसे सक्रिय समय के अनुसार दिन में 3 से 5 सौम्य संदेश भेजता है। लगातार 2 संदेश न खोलने पर स्वतः विराम लेता है और रात्रि शांति समय (रात 10:30 से सुबह 8:30) का पालन करता है।',
      set_notif_enable_label: 'स्मार्ट स्मरण चालू करें',
      set_notif_enable_desc: 'आपके ऐप खोलने के समय को अपने आप सीखता है।',
      set_morning_label: 'सुबह का निश्चित समय',
      set_peak_hours_label: 'सीखे गए प्रमुख सक्रिय घंटे:',
      set_peak_learning: 'आपका दैनिक समय पैटर्न सीखा जा रहा है...',
      set_test_notif: 'नमूना मित्रवत संदेश भेजें',
      notif_status_on: 'सक्रिय',
      notif_status_off: 'बंद',
      notif_status_paused: 'विराम पर',
      notif_status_blocked: 'अवरुद्ध',
      notif_cooldown_active: '2 संदेश अनदेखे रहने पर अस्थायी विराम — कुछ समय बाद सौम्यता से पुनः शुरू होगा।',
      notif_cooldown_normal: 'सक्रिय • कम से कम 3 घंटे के अंतर पर 3 से 5 मित्रवत संदेश।',
      set_data_title: 'स्थानीय गोपनीयता और बैकअप',
      set_data_desc: 'आपका पूरा विवरण केवल इसी ब्राउज़र में रहता है। दूसरे उपकरण में ले जाने के लिए कभी भी बैकअप फ़ाइल सहेजें।',
      set_export: 'बैकअप फ़ाइल सहेजें',
      set_import: 'बैकअप वापस लाएँ',
      set_reset_all: 'सारा स्थानीय डेटा मिटाएँ और रीसेट करें',
      set_trust_title: 'परिचय एवं नियम',

      /* मॉडल्स */
      unlock_badge: 'निःशुल्क विज्ञापन समर्थित सत्र',
      unlock_preparing: 'तैयार हो रहा है:',
      unlock_desc: 'इस संक्षिप्त प्रायोजक विराम के कारण ऑप्टिक रीसेट पूर्णतः निःशुल्क रहता है और अभ्यास के बीच कभी कोई विज्ञापन नहीं आता।',
      unlock_continue: 'सत्र में आगे बढ़ें',
      unlock_counting: '{sec} सेकंड में खुल रहा है...',
      unlock_ready: 'तैयार है — आगे बढ़ने के लिए टैप करें',
      confirm_reset_title: 'क्या पूरा डेटा मिटाएँ?',
      confirm_reset_msg: 'इससे आपकी प्रोफ़ाइल, दैनिक क्रम और नेत्र जाँच का पूरा इतिहास इस उपकरण से स्थायी रूप से हट जाएगा।',
      confirm_reset_yes: 'हाँ, सब मिटाएँ',

      /* टोस्ट संदेश */
      toast_profile_saved: 'आपकी प्रोफ़ाइल सफलतापूर्वक सहेजी गई।',
      toast_name_required: 'कृपया आगे बढ़ने के लिए अपना नाम लिखें।',
      toast_backup_exported: 'बैकअप फ़ाइल आपके उपकरण में डाउनलोड हो गई।',
      toast_backup_imported: 'बैकअप सफलतापूर्वक वापस लाया गया।',
      toast_backup_invalid: 'यह बैकअप फ़ाइल अमान्य है। कृपया सही ऑप्टिक रीसेट बैकअप फ़ाइल चुनें।',
      toast_reset_done: 'सारा स्थानीय डेटा साफ़ कर दिया गया।',
      toast_notif_enabled: 'आपके प्रमुख समय के लिए स्मार्ट स्मरण चालू हो गए।',
      toast_notif_denied: 'ब्राउज़र सेटिंग्स में सूचना अनुमति अवरुद्ध है।',
      toast_notif_unsupported: 'यह ब्राउज़र सूचना सुविधा का समर्थन नहीं करता।',
      toast_notif_sample_sent: 'नमूना मित्रवत संदेश भेजा गया।',
      toast_card_saved: 'स्कोर कार्ड चित्र सहेजा गया।',
      toast_card_shared: 'स्कोर कार्ड साझा किया गया।',
      toast_share_copied: 'स्कोर विवरण क्लिपबोर्ड पर कॉपी हो गया।',
      toast_offline_still: 'अभी भी इंटरनेट बंद है — कृपया मोबाइल डेटा या वाई-फ़ाई चालू करें।',
      toast_online_restored: 'इंटरनेट कनेक्शन पुनः जुड़ गया।'
    }
  };

  /* ------------------------------------------------------------------------
     2. CONTEXT-AWARE AI-STYLE VOICE SCRIPT POOLS (3-4 VARIATIONS PER MOMENT)
     Pure English for 'en' | Pure Devanagari Hindi for 'hi' (Smooth Natural TTS)
     ------------------------------------------------------------------------ */
  var VOICE_POOLS = {
    en: {
      onboarding_welcome: [
        'Welcome, {callName}. Whenever screens tire your eyes, I am right here to guide you through a calm reset.',
        'It is good to meet you, {callName}. Your personal eye relief space is ready whenever screen hours build up.',
        'Welcome to your calm visual space, {callName}. Let us keep your eyes relaxed, focused, and comfortable every day.'
      ],
      home_welcome_back_strain: [
        'Welcome back, {callName}. Your last check showed screen strain at {score} percent — ready for a calm two-minute reset?',
        'Good to see you, {callName}. Since your last freshness score was {score} percent, a short eye relief session will feel great right now.',
        'Hello again, {callName}. Your eyes carried some strain earlier — let us give them two quiet minutes to unwind.'
      ],
      home_welcome_back_fresh: [
        'Welcome back, {callName}. Your last check scored {score} percent fresh — ready to keep your vision sharp?',
        'Good to see you, {callName}. You have kept a steady rhythm — choose a quick check or a calming eye reset.',
        'Hello, {callName}. Let us protect that clear focus with a quick visual break whenever you are ready.'
      ],

      /* Prep Screen Briefings (Begin button stays calmly locked until this finishes) */
      prep_test: [
        '{callName}, let us check your eye freshness. You will see a grid of tiles where one shade is slightly different. Spot and tap it as clearly as you can. Tap Begin whenever you are ready.',
        'Take a calm breath, {callName}. In this twenty-second check, simply find and tap the one tile with a subtle shade difference. Tap Begin when you feel ready.',
        'Ready to measure your screen freshness, {callName}? Spot the single tile that differs slightly in shade across each grid. Tap Begin as soon as you are set.'
      ],
      prep_recheck: [
        'Now let us see how much sharper your eyes feel, {callName}. Spot the tile with a slightly different shade so we can compare before and after your reset. Tap Begin when ready.',
        'Time for your post-relief check, {callName}. Tap the subtle shade difference across the grid to measure your recovery. Tap Begin whenever you are ready.'
      ],
      prep_relief_office: [
        'Relax your shoulders and keep your head still, {callName}. Over the next two minutes, follow the soft green light using only your eyes, then rest through gentle blinks and darkness. Tap Begin when ready.',
        'Sit comfortably and soften your jaw, {callName}. We will guide your eye muscles through smooth motion, slow blinking, focus shifts, and a calm dark rest. Tap Begin whenever you are ready.',
        'Let your screen tension drop, {callName}. Keep your head steady and let only your eyes follow each gentle visual cue over the next two minutes. Tap Begin when you are set.'
      ],
      prep_relief_gamer: [
        'Let us release intense focus lock, {callName}. Keep your head still and let your eyes glide smoothly across the full range to restore crisp tracking speed. Tap Begin when ready.',
        'Time to cool down fast-twitch eye strain, {callName}. Relax your shoulders and follow each smooth visual cue without moving your head. Tap Begin whenever you are ready.'
      ],
      prep_relief_night: [
        'Late-night screens hit your eyes harder, {callName}. We have shifted to warm amber light to help your gaze unwind before sleep. Keep your head relaxed and tap Begin when ready.',
        'Let us gently prepare your eyes for rest tonight, {callName}. Follow the soft warm amber glow slowly, then let your eyelids close in complete darkness. Tap Begin whenever you are ready.'
      ],

      /* Calm 3-2-1 Countdown */
      countdown_3: ['Three'],
      countdown_2: ['Two'],
      countdown_1: ['One'],

      /* Inside 2-Minute Eye Relief (Auto-Transitions between 4 phases) */
      relief_step_2_prep: [
        'Nicely done, {callName}. Now soften your gaze. Gently close and open your eyes in rhythm with the breathing circle to restore natural moisture.',
        'Good work, {callName}. Let us rehydrate dry eyes. Blink slowly and fully each time the circle closes.',
        'Very smooth, {callName}. Shift into slow blinking now — close your eyelids softly as the ring draws inward.'
      ],
      relief_step_3_prep: [
        'Great rhythm, {callName}. Next, let us loosen your focusing lens. Shift your gaze from the center dot to a distant point across the room at each soft chime.',
        'Well done, {callName}. Now gently look at the center dot, and when you hear the chime, look far across the room to release close-up tension.',
        'You are doing wonderfully, {callName}. Alternate between the center glow and a distant object across the room as each gentle tone guides you.'
      ],
      relief_step_4_prep: [
        'Final step, {callName}. Close your eyes completely and rest in total darkness for twenty seconds. Keep them closed — I will sound a soft bell when it is time to open.',
        'Last twenty seconds, {callName}. Gently close your eyelids and let all screen light fade away. Rest fully until you hear the soft singing bowl chime.',
        'Now for deep dark rest, {callName}. Close your eyes softly and breathe out. Do not worry about the timer — the gentle chime will guide you back.'
      ],

      /* Relief Completed -> Re-Check Hook */
      relief_complete: [
        'Slowly open your eyes, {callName}. Your two-minute reset is complete. Let us run a quick twenty-second re-check now to see how much sharper and lighter your eyes feel.',
        'Welcome back, {callName}. Notice how much calmer your gaze feels. Tap Re-Check Eye Freshness so we can compare your eye clarity right after your reset.',
        'Your eye reset is complete, {callName}. While your muscles feel fresh, let us take twenty seconds to re-check your visual score and measure the improvement.'
      ],

      /* Test Results: Baseline (First Check) */
      test_result_first_high: [
        'Your eye freshness is {score} percent, {callName} — a strong baseline. Even with healthy vision today, a quick two-minute relief right now will lock in this clarity for the next few hours. Tap Start Eye Relief.',
        'Great start, {callName} — {score} percent fresh. Let us save this baseline, and still run a two-minute reset so your eyes stay comfortable during the hours ahead.'
      ],
      test_result_first_low: [
        'Your eye freshness is {score} percent, {callName}. Your eyes are showing clear signs of screen fatigue. Tap Start Eye Relief right now so we can relax those tired muscles.',
        'We recorded {score} percent as your starting baseline, {callName}. Screen strain is noticeable — let us begin a calm two-minute eye relief immediately.'
      ],

      /* Test Results: Better than Last Check */
      test_result_better_high: [
        'Excellent progress, {callName} — {score} percent fresh, up {delta} percent from your last check. To protect this sharp vision for the coming hours, let us do a quick two-minute eye relief now.',
        'Your eyes scored {score} percent, {callName} — {delta} percent better than last time. Keep this freshness lasting longer with a calm two-minute reset right now.'
      ],
      test_result_better_low: [
        'Your freshness rose to {score} percent, {callName} — up {delta} percent from your last check, though mild strain still remains. Tap Start Eye Relief to clear the rest of that fatigue.',
        'Moving in the right direction, {callName}: {score} percent, up {delta} percent from last time. A quick two-minute relief now will help your eyes feel truly rested.'
      ],

      /* Test Results: Worse than Last Check */
      test_result_worse_high: [
        'Your freshness is {score} percent, {callName} — {delta} percent lower than your previous check. Your eyes are still coping well, so a two-minute reset right now will stop fatigue before it builds.',
        'You scored {score} percent, {callName}, down {delta} percent from last time. Catching this early with a two-minute eye relief will keep your focus steady.'
      ],
      test_result_worse_low: [
        'Your freshness dipped to {score} percent, {callName} — {delta} percent lower than your last check. Screen fatigue is building up, so please tap Start Eye Relief right now.',
        'Noticeable fatigue here, {callName}: {score} percent, which is {delta} percent below your last check. Let us give your eye muscles two calm minutes of relief right away.'
      ],

      /* Test Results: Same as Last Check */
      test_result_same_high: [
        'Steady vision, {callName} — right at {score} percent, matching your last check. Let us seal in this calm clarity for longer with a two-minute eye relief.',
        'Consistent at {score} percent, {callName}. Even steady eyes love preventative care — tap Start Eye Relief to keep strain away.'
      ],
      test_result_same_low: [
        'Your score stayed at {score} percent, {callName}, matching your last check. That lingering screen tension needs a break — tap Start Eye Relief now.',
        'Still holding at {score} percent, {callName}. Let us clear that ongoing eye fatigue with a soothing two-minute reset right now.'
      ],

      /* Test Results: Immediately After Eye Relief (Before vs After!) */
      test_result_after_relief_up: [
        'Wonderful result, {callName}! Your visual freshness climbed to {score} percent — {delta} percent sharper right after your two-minute eye reset. Notice how well your eyes respond to short breaks.',
        'Look at that recovery, {callName}: {score} percent fresh, jumping {delta} percent higher after your relief session. Your eye muscles are visibly more relaxed now.'
      ],
      test_result_after_relief_steady: [
        'Your post-relief check came in at {score} percent, {callName}. Your eyes are calmer and stabilized — remember to step away briefly if you have another long screen stretch ahead.',
        'Re-check complete at {score} percent, {callName}. Your visual pace is steady and your eyes have had a healthy break from close-up strain.'
      ],

      /* Settings Voice Preview */
      voice_preview: [
        'Hello {callName}. This is your OpticReset voice guide — calm, clear, and right here whenever your eyes need a break.'
      ]
    },

    hi: {
      onboarding_welcome: [
        'स्वागत है, {callName}। जब भी स्क्रीन से आपकी आँखें थकें, मैं शांत विश्राम में आपका मार्गदर्शन करने के लिए यहीं रहूँगा।',
        'आपसे जुड़कर प्रसन्नता हुई, {callName}। आपका व्यक्तिगत नेत्र विश्राम स्थान अब पूरी तरह तैयार है।',
        'ऑप्टिक रीसेट में आपका स्वागत है, {callName}। आइए हर दिन आपकी आँखों को शांत, तरोताज़ा और तनावमुक्त रखें।'
      ],
      home_welcome_back_strain: [
        'पुनः स्वागत है, {callName}। आपकी पिछली जाँच में आँखों की ताज़गी {score} प्रतिशत रही थी — क्या अभी दो मिनट का शांत विश्राम शुरू करें?',
        'नमस्कार, {callName}। पिछली जाँच में आँखों पर हल्का तनाव दिखा था। अभी दो मिनट का नेत्र विश्राम आपको बहुत हल्का महसूस कराएगा।',
        'स्वागत है, {callName}। आपकी आँखों को थोड़े विश्राम की आवश्यकता है — आइए दो शांत मिनटों में यह थकान दूर करें।'
      ],
      home_welcome_back_fresh: [
        'पुनः स्वागत है, {callName}। पिछली जाँच में आपकी आँखें {score} प्रतिशत ताज़ा थीं — आइए इस स्पष्टता को बनाए रखें।',
        'नमस्कार, {callName}। आपकी नियमित देखभाल सराहनीय है। आप त्वरित जाँच या दो मिनट का शांत विश्राम चुन सकते हैं।',
        'स्वागत है, {callName}। जब भी आप तैयार हों, आइए अपनी आँखों को एक सौम्य विराम दें।'
      ],

      /* तैयारी स्क्रीन निर्देश (निर्देश पूरा होने तक शुरू करें बटन शांत रूप से रुका रहेगा) */
      prep_test: [
        '{callName}, आइए आपकी आँखों की ताज़गी जाँचते हैं। सामने कई बॉक्स दिखेंगे जिनमें से एक का रंग हल्का सा अलग होगा। उसे ध्यान से पहचानकर टैप करें। तैयार होने पर शुरू करें दबाएँ।',
        'एक शांत साँस लें, {callName}। इस बीस सेकंड की जाँच में केवल उस एक बॉक्स को चुनें जिसका रंग बाकी से थोड़ा भिन्न है। जब तैयार हों, शुरू करें पर टैप करें।',
        'आइए आपकी दृष्टि की ताज़गी नापते हैं, {callName}। हर ग्रिड में हल्के अलग रंग वाले एक बॉक्स को पहचानकर चुनें। तैयार होते ही शुरू करें दबाएँ।'
      ],
      prep_recheck: [
        'अब देखते हैं कि विश्राम के बाद आपकी आँखें कितनी अधिक स्पष्ट हुई हैं, {callName}। हल्के अलग रंग वाले बॉक्स को चुनें ताकि हम पहले और बाद का अंतर देख सकें। तैयार होने पर शुरू करें दबाएँ।',
        'विश्राम के बाद पुनः जाँच का समय है, {callName}। अलग रंग के बॉक्स को पहचानकर अपनी आँखों की ताज़गी का सुधार नापें। तैयार होते ही शुरू करें दबाएँ।'
      ],
      prep_relief_office: [
        'अपने कंधों को ढीला छोड़ें और सिर स्थिर रखें, {callName}। अगले दो मिनट में केवल आँखों से सौम्य हरे प्रकाश का पीछा करें, फिर धीमी पलकों और अंधकार में विश्राम करें। तैयार होने पर शुरू करें दबाएँ।',
        'आराम से बैठें और चेहरे का तनाव छोड़ दें, {callName}। हम आँखों की मांसपेशियों को सहज गति, धीमी पलक ताल, दृष्टि बदलाव और शांत अंधकार विश्राम देंगे। तैयार होते ही शुरू करें दबाएँ।',
        'स्क्रीन की थकान को अब विराम दें, {callName}। सिर को बिना हिलाए केवल आँखों से हर सौम्य संकेत का पालन करें। जब आप सहज हों, शुरू करें दबाएँ।'
      ],
      prep_relief_gamer: [
        'लगातार तेज़ फोकस से जकड़ी आँखों को अब शांत करते हैं, {callName}। सिर स्थिर रखकर केवल आँखों से पूरी गति का अनुसरण करें ताकि आपकी दृष्टि फिर से तेज़ और सहज हो। तैयार होने पर शुरू करें दबाएँ।',
        'आइए आँखों के गहरे तनाव को हल्का करें, {callName}। कंधे ढीले छोड़ें और बिना सिर हिलाए सौम्य प्रकाश के साथ आँखों को घुमाएँ। तैयार होते ही शुरू करें दबाएँ।'
      ],
      prep_relief_night: [
        'रात में स्क्रीन की रोशनी आँखों को अधिक थकाती है, {callName}। सोने से पहले आपकी आँखों को शांत करने के लिए सौम्य सुनहरा प्रकाश चुना गया है। सिर स्थिर रखें और तैयार होने पर शुरू करें दबाएँ।',
        'आइए रात्रि विश्राम के लिए आँखों को कोमलता से तैयार करें, {callName}। धीमे सुनहरे प्रकाश के साथ चलें और अंत में गहरे अंधकार में आँखें बंद करें। तैयार होते ही शुरू करें दबाएँ।'
      ],

      /* शांत 3-2-1 उलटी गिनती */
      countdown_3: ['तीन'],
      countdown_2: ['दो'],
      countdown_1: ['एक'],

      /* 2-मिनट नेत्र विश्राम के भीतर स्वतः चरण परिवर्तन */
      relief_step_2_prep: [
        'बहुत अच्छा, {callName}। अब अपनी दृष्टि को कोमल बनाएँ। घेरे की धीमी गति के साथ आराम से पलकें बंद करें और खोलें ताकि आँखों की नमी लौट आए।',
        'शाबाश, {callName}। अब सूखी आँखों को नमी देते हैं। हर बार घेरा सिमटने पर धीरे और पूरी तरह पलकें झपकाएँ।',
        'अति उत्तम, {callName}। अब धीमी पलक ताल पर आएँ — सौम्य घेरे की लय में शांत होकर पलकें बंद करें और खोलें।'
      ],
      relief_step_3_prep: [
        'संतुलित लय है, {callName}। अब आँखों के लेंस की जकड़न खोलते हैं। हर मधुर घंटी पर केंद्र के बिंदु से कमरे में दूर किसी वस्तु पर अपनी नज़र ले जाएँ।',
        'बहुत बढ़िया, {callName}। पहले केंद्र के सौम्य बिंदु को देखें, और घंटी बजने पर कमरे में दूर किसी वस्तु पर ध्यान केंद्रित करें।',
        'आप बहुत सहजता से कर रहे हैं, {callName}। हर सौम्य ध्वनि के साथ निकट के बिंदु और दूर की वस्तु के बीच अपनी दृष्टि बदलें।'
      ],
      relief_step_4_prep: [
        'अंतिम चरण, {callName}। अब बीस सेकंड के लिए अपनी आँखें पूरी तरह बंद कर लें और अंधकार में विश्राम करें। समय पूरा होते ही मधुर घंटी आपको संकेत देगी।',
        'आखिरी बीस सेकंड, {callName}। पलकों को कोमलता से बंद करें और सारा प्रकाश भूल जाएँ। जब तक शांत घंटी न बजे, आँखें बंद ही रखें।',
        'अब गहरे अंधकार विश्राम का समय है, {callName}। आँखें बंद करके लंबी शांत साँस छोड़ें। समय की चिंता न करें — मधुर घंटी आपको वापस बुला लेगी।'
      ],

      /* विश्राम पूर्ण -> पुनः जाँच सुझाव */
      relief_complete: [
        'धीरे से अपनी आँखें खोलें, {callName}। आपका दो मिनट का नेत्र विश्राम पूर्ण हुआ। अब बीस सेकंड की पुनः जाँच करें और देखें कि आपकी आँखें पहले से कितनी अधिक स्पष्ट और हल्की हो गई हैं।',
        'स्वागत है, {callName}। महसूस करें कि आपकी दृष्टि कितनी शांत हो गई है। आइए अब बीस सेकंड में आँखों की ताज़गी फिर से जाँचकर सुधार देखें।',
        'आपका नेत्र विश्राम पूरा हुआ, {callName}। अभी जब आपकी आँखें तरोताज़ा हैं, एक त्वरित पुनः जाँच करके पहले और बाद का अंतर अवश्य देखें।'
      ],

      /* जाँच परिणाम: प्रथम आधार स्कोर */
      test_result_first_high: [
        '{callName}, आपकी आँखों की ताज़गी {score} प्रतिशत है — यह बहुत अच्छा आधार स्कोर है। फिर भी इस ताज़गी को आने वाले घंटों तक सुरक्षित रखने के लिए अभी दो मिनट का नेत्र विश्राम अवश्य करें।',
        'बहुत बढ़िया शुरुआत, {callName} — आपकी आँखें {score} प्रतिशत ताज़ा हैं। इस स्पष्टता को लंबे समय तक बनाए रखने के लिए अभी दो मिनट का शांत विश्राम शुरू करें।'
      ],
      test_result_first_low: [
        '{callName}, आपकी आँखों की ताज़गी {score} प्रतिशत आई है। आँखों पर स्क्रीन की थकान साफ़ दिख रही है। कृपया अभी दो मिनट का नेत्र विश्राम शुरू करें ताकि मांसपेशियों को तुरंत आराम मिले।',
        'आपका प्रथम आधार स्कोर {score} प्रतिशत दर्ज हुआ है, {callName}। आपकी आँखें थकी हुई हैं — आइए बिना देर किए अभी दो मिनट का शांत नेत्र विश्राम करें।'
      ],

      /* जाँच परिणाम: पिछली जाँच से बेहतर */
      test_result_better_high: [
        'बहुत शानदार प्रगति, {callName} — आपकी आँखों की ताज़गी {score} प्रतिशत है, जो पिछली जाँच से {delta} प्रतिशत बेहतर है। इस बढ़िया स्थिति को लंबे समय तक बनाए रखने के लिए अभी दो मिनट का नेत्र विश्राम करें।',
        'बधाई हो, {callName}। आपका स्कोर {score} प्रतिशत रहा, जो पिछली बार से {delta} प्रतिशत अधिक है। आँखों को आगे के घंटों के लिए सुरक्षित रखने हेतु अभी एक शांत विश्राम सत्र पूरा करें।'
      ],
      test_result_better_low: [
        'आपकी ताज़गी बढ़कर {score} प्रतिशत हो गई है, {callName} — यह पिछली जाँच से {delta} प्रतिशत बेहतर है, पर हल्का तनाव अभी शेष है। इसे पूरी तरह मिटाने के लिए अभी नेत्र विश्राम शुरू करें।',
        'अच्छा सुधार है, {callName}: {score} प्रतिशत स्कोर, पिछली बार से {delta} प्रतिशत ऊपर। बची हुई थकान दूर करने के लिए अभी दो मिनट का विश्राम बहुत लाभकारी होगा।'
      ],

      /* जाँच परिणाम: पिछली जाँच से कम */
      test_result_worse_high: [
        'आपकी ताज़गी {score} प्रतिशत रही, {callName} — यह पिछली जाँच से {delta} प्रतिशत कम है। अभी दृष्टि संतुलित है, इसलिए थकान बढ़ने से पहले दो मिनट का नेत्र विश्राम कर लेना सबसे सही रहेगा।',
        'आपका स्कोर {score} प्रतिशत आया है, {callName}, जो पिछली बार से {delta} प्रतिशत नीचे है। समय रहते दो मिनट का विश्राम करने से आपकी एकाग्रता बनी रहेगी।'
      ],
      test_result_worse_low: [
        '{callName}, आपकी आँखों की ताज़गी घटकर {score} प्रतिशत रह गई है — यह पिछली जाँच से {delta} प्रतिशत कम है। स्क्रीन की थकान बढ़ रही है, कृपया अभी नेत्र विश्राम शुरू करें।',
        'आँखों पर स्पष्ट थकान दिख रही है, {callName}: स्कोर {score} प्रतिशत है, जो पिछली जाँच से {delta} प्रतिशत कम है। आइए तुरंत दो मिनट का शांत नेत्र विश्राम करें।'
      ],

      /* जाँच परिणाम: पिछली जाँच के समान */
      test_result_same_high: [
        'स्थिर और स्पष्ट दृष्टि है, {callName} — पिछली जाँच के समान {score} प्रतिशत। इस ताज़गी को और लंबे समय तक बनाए रखने के लिए आइए अभी दो मिनट का नेत्र विश्राम करें।',
        'आपका स्कोर {score} प्रतिशत पर संतुलित है, {callName}। स्वस्थ आँखों की निरंतर सुरक्षा के लिए अभी एक संक्षिप्त नेत्र विश्राम अवश्य करें।'
      ],
      test_result_same_low: [
        'आपकी ताज़गी पिछली बार की तरह ही {score} प्रतिशत पर बनी हुई है, {callName}। इस जमी हुई थकान को हटाने के लिए कृपया अभी दो मिनट का नेत्र विश्राम शुरू करें।',
        'स्कोर अभी भी {score} प्रतिशत है, {callName}। आँखों की लगातार थकान को दूर करने के लिए आइए अभी शांत विश्राम सत्र करें।'
      ],

      /* जाँच परिणाम: नेत्र विश्राम के तुरंत बाद (पहले बनाम बाद में) */
      test_result_after_relief_up: [
        'अद्भुत परिणाम, {callName}! दो मिनट के विश्राम के तुरंत बाद आपकी आँखों की ताज़गी {score} प्रतिशत हो गई — यानी पहले से {delta} प्रतिशत अधिक स्पष्ट। छोटे विराम आपकी आँखों के लिए सचमुच असरदार हैं।',
        'शानदार सुधार देखा गया है, {callName}: आपकी ताज़गी {score} प्रतिशत पर पहुँच गई है, जो विश्राम से {delta} प्रतिशत बेहतर है। आपकी आँखों की मांसपेशियाँ अब काफ़ी हल्की और शांत हैं।'
      ],
      test_result_after_relief_steady: [
        'विश्राम के बाद आपकी जाँच {score} प्रतिशत रही, {callName}। आपकी आँखें शांत और स्थिर हो चुकी हैं — यदि आगे फिर लंबा स्क्रीन कार्य है तो समय-समय पर छोटा विराम अवश्य लें।',
        'पुनः जाँच {score} प्रतिशत पर पूर्ण हुई, {callName}। आपकी दृष्टि संतुलित है और आँखों को निकट तनाव से अच्छा आराम मिला है।'
      ],

      /* सेटिंग्स आवाज़ नमूना */
      voice_preview: [
        'नमस्कार {callName}। मैं आपका ऑप्टिक रीसेट आवाज़ सहायक हूँ — शांत, स्पष्ट और हर पल आपकी आँखों की देखभाल के लिए तत्पर।'
      ]
    }
  };

  /* ------------------------------------------------------------------------
     3. FRIENDLY DYNAMIC NOTIFICATION TEMPLATES (PURE EN & PURE HI)
     ------------------------------------------------------------------------ */
  var NOTIF_TEMPLATES = {
    en: {
      title_morning: 'Good morning, {callName}',
      title_day: 'Calm eye break, {callName}',
      title_evening: 'Ease screen strain, {callName}',
      morning: [
        'It is {time}. Start your screen hours with relaxed, resilient eye muscles — ready for a quick 20-second freshness check?',
        'It is {time}. A calm 2-minute visual reset this morning helps your eyes stay sharp and strain-free all day.',
        'It is {time}. Give your gaze a fresh start before heavy screen work begins — open OpticReset for a quick check.'
      ],
      day_with_last: [
        'It is {time}. Your last eye check was {elapsed} ago — a quick 2-minute reset now keeps your eye muscles flexible and focus clear.',
        'It is {time}, and {elapsed} have passed since your last check. Refresh your blink rate and protect your visual comfort right now.',
        'It is {time}. It has been {elapsed} since your last reset — spare two quiet minutes for lighter, clearer vision.'
      ],
      day_no_last: [
        'It is {time}. Long screen focus slows your blink rate — a 2-minute eye reset right now restores crisp, relaxed vision.',
        'It is {time}. Give your focusing muscles a quick stretch and check your eye freshness in just 20 seconds.'
      ],
      evening: [
        'It is {time}. Evening screens build quiet eye fatigue — unwind with warm amber light so your eyes rest deeply tonight.',
        'It is {time}. Your last check was {elapsed} ago — close out your screen day with a soothing 2-minute visual wind-down.'
      ]
    },
    hi: {
      title_morning: 'सुप्रभात, {callName}',
      title_day: 'आँखों को थोड़ा आराम दें, {callName}',
      title_evening: 'शाम का शांत नेत्र विश्राम, {callName}',
      morning: [
        'अभी {time} हो रहे हैं। स्वस्थ और शांत नेत्र मांसपेशियों के साथ अपने दिन की शुरुआत करें — क्या 20 सेकंड की ताज़गी जाँच के लिए तैयार हैं?',
        'अभी {time} हो रहे हैं। सुबह 2 मिनट का सौम्य नेत्र अभ्यास दिन भर आपकी एकाग्रता और स्पष्टता बनाए रखता है।',
        'अभी {time} हो रहे हैं। स्क्रीन कार्य बढ़ने से पहले अपनी दृष्टि को तरोताज़ा करें — अभी ऑप्टिक रीसेट खोलें।'
      ],
      day_with_last: [
        'अभी {time} हो रहे हैं। आपकी पिछली नेत्र जाँच {elapsed} पहले हुई थी — अभी 2 मिनट का विश्राम आपकी आँखों की मांसपेशियों को लचीला और स्पष्ट रखेगा।',
        'अभी {time} हो रहे हैं और पिछली जाँच को {elapsed} बीत चुके हैं। अपनी पलक दर संतुलित करें और आँखों को हल्का महसूस कराएँ।',
        'अभी {time} हो रहे हैं। पिछली जाँच के बाद {elapsed} हो गए हैं — ताज़ा और तनावमुक्त दृष्टि के लिए अभी एक छोटा विराम लें।'
      ],
      day_no_last: [
        'अभी {time} हो रहे हैं। लगातार स्क्रीन देखने से आँखें थकती हैं — 2 मिनट का शांत अभ्यास तुरंत हल्कापन लाएगा।',
        'अभी {time} हो रहे हैं। अपनी नेत्र मांसपेशियों को आराम देने के लिए 20 सेकंड की ताज़गी जाँच अभी करें।'
      ],
      evening: [
        'अभी {time} हो रहे हैं। शाम के स्क्रीन घंटे आँखों में गहरी थकान भरते हैं — सौम्य सुनहरे विश्राम से अपनी आँखों को शांत करें।',
        'अभी {time} हो रहे हैं। पिछली जाँच को {elapsed} हो चुके हैं — दिन समाप्त होने से पहले 2 मिनट का शांत नेत्र विश्राम अवश्य करें।'
      ]
    }
  };

  /* ------------------------------------------------------------------------
     4. TRUST & LEGAL MODAL DOCUMENTS (5 PAGES — PURE EN & PURE HI)
     ------------------------------------------------------------------------ */
  var TRUST_DOCS = {
    en: {
      about: {
        title: 'About OpticReset',
        html:
          '<p>OpticReset is a free, calm, zero-login visual wellness web application built for people who spend long hours on phones, laptops, and monitors.</p>' +
          '<h4>Our Philosophy</h4>' +
          '<p>Most people monitor phone battery levels every hour, yet rarely pause to notice silent eye fatigue until headaches or dryness set in. OpticReset turns proven visual relaxation habits into a simple 2-minute daily ritual.</p>' +
          '<h4>Built for Trust &amp; Comfort</h4>' +
          '<ul>' +
          '<li>Eye-safe dark clinical palette designed to prevent glare on strained eyes.</li>' +
          '<li>Zero ads inside active visual exercises or fatigue checks.</li>' +
          '<li>100% private local storage — no account, no password, and no personal data collection.</li>' +
          '</ul>'
      },
      science: {
        title: 'Science & Method',
        html:
          '<p>OpticReset combines four widely practiced ergonomic and visual relaxation routines into a structured two-minute flow:</p>' +
          '<h4>1. Infinity Orbit (45 Seconds)</h4>' +
          '<p>Slow Figure-8 tracking gently moves all six extraocular muscles through a smooth, balanced arc after hours of staring at a fixed narrow zone.</p>' +
          '<h4>2. Slow Blink Sync (30 Seconds)</h4>' +
          '<p>Digital screen focus commonly reduces involuntary blinking from roughly 15 blinks per minute down to around 5, contributing to surface dryness. Guided slow blinking helps spread a fresh tear layer.</p>' +
          '<h4>3. Near-Far Focus Shift (25 Seconds)</h4>' +
          '<p>Alternating gaze between a close point and a distant object encourages the ciliary focusing muscles to relax out of sustained close-up lock.</p>' +
          '<h4>4. 20-20-20 Dark Rest (20 Seconds)</h4>' +
          '<p>Inspired by the widely recommended 20-20-20 screen-break guideline, twenty seconds of complete darkness with closed eyes lets light-sensitive receptors recover calmly.</p>' +
          '<p><em>Important: OpticReset is a general wellness tool and is not intended for medical diagnosis or treatment.</em></p>'
      },
      privacy: {
        title: 'Privacy Policy',
        html:
          '<p>Your privacy is central to OpticReset. We designed this web application so that your personal profile never needs a user account or cloud database.</p>' +
          '<h4>Data Stored Locally on Your Device</h4>' +
          '<ul>' +
          '<li>Your chosen display name, assistant address style, language, and audio preferences.</li>' +
          '<li>Your 20-second freshness scores, completed eye relief sessions, daily streak, and local opening-hour habits for smart reminders.</li>' +
          '</ul>' +
          '<p>All of this information stays strictly inside your browser\'s local storage. You can export a JSON copy or permanently delete everything from Settings at any time.</p>' +
          '<h4>Online Access &amp; Advertising</h4>' +
          '<p>OpticReset stays 100% free through clean, non-intrusive advertising displayed strictly outside active exercise screens. Third-party ad partners (such as Google AdSense) may use standard cookies in accordance with their privacy policies to serve relevant, eye-safe wellness advertisements.</p>'
      },
      terms: {
        title: 'Terms of Use',
        html:
          '<p>By accessing or using OpticReset, you agree to the following clear and simple terms:</p>' +
          '<ul>' +
          '<li><strong>Wellness Purpose Only:</strong> OpticReset offers guided visual relaxation exercises and a contrast-response self-check for general comfort and awareness. It is not a medical device, optometric test, or clinical treatment.</li>' +
          '<li><strong>Listen to Your Eyes:</strong> Stop any exercise immediately if you feel dizziness, pain, or visual discomfort, and consult a qualified eye-care specialist.</li>' +
          '<li><strong>Free Ad-Supported Access:</strong> OpticReset is provided free of charge and requires an active internet connection.</li>' +
          '<li><strong>Local Responsibility:</strong> Because history is stored privately on your own device, clearing browser storage without exporting a backup will erase local records.</li>' +
          '</ul>'
      },
      contact: {
        title: 'Contact & Feedback',
        html:
          '<p>We continuously refine OpticReset to make everyday screen breaks calmer, smoother, and more helpful for users worldwide.</p>' +
          '<h4>How to Reach Us</h4>' +
          '<p>For feedback, accessibility suggestions, partnership inquiries, or privacy questions, please reach out at:</p>' +
          '<p><strong>Email:</strong> support@opticreset.app</p>' +
          '<h4>Medical Emergencies</h4>' +
          '<p>Please note that we cannot provide personal medical advice. For sudden vision changes, eye injuries, or persistent pain, contact a licensed eye doctor immediately.</p>'
      }
    },
    hi: {
      about: {
        title: 'ऑप्टिक रीसेट के बारे में',
        html:
          '<p>ऑप्टिक रीसेट एक पूर्णतः निःशुल्क, शांत और बिना लॉगिन वाला दृश्य विश्राम वेब-ऐप है, जिसे मोबाइल, लैपटॉप और मॉनिटर पर लंबे समय तक काम करने वाले लोगों के लिए बनाया गया है।</p>' +
          '<h4>हमारा उद्देश्य</h4>' +
          '<p>हम हर घंटे अपने फोन की बैटरी देखते हैं, लेकिन आँखों की चुपचाप बढ़ती थकान पर तब तक ध्यान नहीं देते जब तक जलन या सिरदर्द न शुरू हो जाए। ऑप्टिक रीसेट प्रमाणित नेत्र विश्राम आदतों को एक सरल 2-मिनट के दैनिक अभ्यास में बदलता है।</p>' +
          '<h4>भरोसा और आराम</h4>' +
          '<ul>' +
          '<li>थकी हुई आँखों के लिए बिना चमक वाला गहरा शांत रंग संयोजन।</li>' +
          '<li>सक्रिय नेत्र अभ्यास और जाँच के दौरान स्क्रीन पर शून्य विज्ञापन।</li>' +
          '<li>100% निजी स्थानीय संग्रहण — कोई खाता, पासवर्ड या व्यक्तिगत डेटा अपलोड नहीं।</li>' +
          '</ul>'
      },
      science: {
        title: 'विज्ञान एवं विधि',
        html:
          '<p>ऑप्टिक रीसेट चार स्थापित दृश्य विश्राम अभ्यासों को एक संतुलित 2-मिनट की प्रक्रिया में जोड़ता है:</p>' +
          '<h4>1. अनंत गति अभ्यास (45 सेकंड)</h4>' +
          '<p>धीमी अनंत आकृति का अनुसरण करने से एक ही बिंदु पर अटकी आँखों की सभी छह बाहरी मांसपेशियों को कोमल खिंचाव मिलता है।</p>' +
          '<h4>2. धीमी पलक ताल (30 सेकंड)</h4>' +
          '<p>स्क्रीन देखते समय पलक झपकने की दर लगभग 15 प्रति मिनट से घटकर 5 के आसपास रह जाती है, जिससे सूखापन बढ़ता है। धीमी पलक ताल आँखों की प्राकृतिक नमी लौटाती है।</p>' +
          '<h4>3. निकट-दूर दृष्टि बदलाव (25 सेकंड)</h4>' +
          '<p>निकट के बिंदु और कमरे में दूर की वस्तु के बीच बारी-बारी से ध्यान बदलने से आँखों की फोकस मांसपेशियों की जकड़न ढीली होती है।</p>' +
          '<h4>4. 20-20-20 अंधकार विश्राम (20 सेकंड)</h4>' +
          '<p>नेत्र विशेषज्ञों के 20-20-20 नियम से प्रेरित यह बीस सेकंड का पूर्ण अंधकार विश्राम आँखों की प्रकाश-संवेदी नसों को गहरा आराम देता है।</p>' +
          '<p><em>महत्वपूर्ण: यह केवल सामान्य विश्राम का माध्यम है, कोई चिकित्सीय जाँच या इलाज नहीं।</em></p>'
      },
      privacy: {
        title: 'गोपनीयता नीति',
        html:
          '<p>आपकी गोपनीयता ऑप्टिक रीसेट की नींव है। इस वेब-ऐप को ऐसे बनाया गया है कि आपको कभी कोई खाता बनाने या व्यक्तिगत विवरण सर्वर पर भेजने की आवश्यकता न पड़े।</p>' +
          '<h4>केवल आपके उपकरण में सुरक्षित जानकारी</h4>' +
          '<ul>' +
          '<li>आपका नाम, आवाज़ सहायक की संबोधन शैली, भाषा और ध्वनि पसंद।</li>' +
          '<li>आपकी 20-सेकंड ताज़गी जाँच का इतिहास, पूर्ण किए गए विश्राम सत्र, दैनिक क्रम और स्मरण संदेशों के लिए सक्रिय घंटे।</li>' +
          '</ul>' +
          '<p>यह सारा डेटा केवल आपके ब्राउज़र के स्थानीय संग्रहण में रहता है। आप सेटिंग्स से कभी भी इसकी बैकअप फ़ाइल सहेज सकते हैं या सारा डेटा स्थायी रूप से मिटा सकते हैं।</p>' +
          '<h4>ऑनलाइन उपयोग और विज्ञापन</h4>' +
          '<p>ऑप्टिक रीसेट को 100% निःशुल्क रखने के लिए सक्रिय अभ्यास स्क्रीन के बाहर संतुलित विज्ञापन दिखाए जाते हैं। विज्ञापन सहयोगी अपनी गोपनीयता नीति के अनुसार मानक कुकीज़ का उपयोग कर सकते हैं।</p>'
      },
      terms: {
        title: 'उपयोग की शर्तें',
        html:
          '<p>ऑप्टिक रीसेट का उपयोग करके आप निम्नलिखित सरल और स्पष्ट शर्तों से सहमत होते हैं:</p>' +
          '<ul>' +
          '<li><strong>केवल सामान्य विश्राम हेतु:</strong> यह ऐप दृश्य आराम और स्क्रीन थकान के स्व-आकलन के लिए है। यह कोई चिकित्सीय उपकरण या डॉक्टर का विकल्प नहीं है।</li>' +
          '<li><strong>आँखों के संकेत समझें:</strong> यदि किसी अभ्यास के दौरान चक्कर, दर्द या असहजता लगे, तो तुरंत रुकें और योग्य नेत्र चिकित्सक से परामर्श लें।</li>' +
          '<li><strong>निःशुल्क ऑनलाइन सेवा:</strong> यह सेवा पूर्णतः निःशुल्क है और इसके संचालन हेतु सक्रिय इंटरनेट कनेक्शन आवश्यक है।</li>' +
          '<li><strong>स्थानीय बैकअप:</strong> आपका इतिहास आपके ही उपकरण में सुरक्षित रहता है, इसलिए ब्राउज़र डेटा मिटाने से पहले बैकअप फ़ाइल सहेज लेना उचित है।</li>' +
          '</ul>'
      },
      contact: {
        title: 'संपर्क एवं सुझाव',
        html:
          '<p>हम ऑप्टिक रीसेट को हर दिन और अधिक शांत, सरल तथा उपयोगी बनाने के लिए निरंतर प्रयासरत हैं।</p>' +
          '<h4>हमसे कैसे जुड़ें</h4>' +
          '<p>सुझाव, गोपनीयता संबंधी प्रश्न या सहयोग के लिए आप हमें ईमेल कर सकते हैं:</p>' +
          '<p><strong>ईमेल:</strong> support@opticreset.app</p>' +
          '<h4>चिकित्सीय आपात स्थिति</h4>' +
          '<p>कृपया ध्यान दें कि हम व्यक्तिगत चिकित्सीय सलाह नहीं देते। आँखों में अचानक बदलाव, चोट या लगातार दर्द होने पर तुरंत योग्य नेत्र चिकित्सक से संपर्क करें।</p>'
      }
    }
  };

  /* ------------------------------------------------------------------------
     5. UTILITY & FORMATTING HELPERS
     ------------------------------------------------------------------------ */
  function normalizeLang(lang) {
    return SUPPORTED_LANGS.indexOf(lang) !== -1 ? lang : DEFAULT_LANG;
  }

  function interpolate(str, vars) {
    if (!str || !vars) return str || '';
    return String(str).replace(/\{([a-zA-Z0-9_]+)\}/g, function (match, key) {
      return vars[key] !== undefined && vars[key] !== null ? String(vars[key]) : '';
    });
  }

  function pickNonRepeating(poolKey, arr) {
    if (!arr || !arr.length) return '';
    if (arr.length === 1) return arr[0];
    var prev = lastPoolIndex[poolKey];
    var idx = Math.floor(Math.random() * arr.length);
    if (idx === prev) {
      idx = (idx + 1) % arr.length;
    }
    lastPoolIndex[poolKey] = idx;
    return arr[idx];
  }

  function getTimeOfDay(dateObj) {
    var d = dateObj || new Date();
    var h = d.getHours();
    if (h >= 5 && h < 12) return 'morning';
    if (h >= 12 && h < 17) return 'afternoon';
    if (h >= 17 && h < 21) return 'evening';
    return 'night';
  }

  function formatTime(dateObj, lang) {
    var l = normalizeLang(lang || currentLang);
    var d = dateObj instanceof Date ? dateObj : new Date(dateObj || Date.now());
    var hours = d.getHours();
    var mins = d.getMinutes();
    var padMin = mins < 10 ? '0' + mins : String(mins);
    var h12 = hours % 12 || 12;

    if (l === 'hi') {
      var period = 'सुबह';
      if (hours >= 12 && hours < 17) period = 'दोपहर';
      else if (hours >= 17 && hours < 21) period = 'शाम';
      else if (hours >= 21 || hours < 5) period = 'रात';
      return period + ' ' + h12 + ':' + padMin + ' बजे';
    }
    var ampm = hours >= 12 ? 'PM' : 'AM';
    return h12 + ':' + padMin + ' ' + ampm;
  }

  function formatHourLabel(hour24, lang) {
    var l = normalizeLang(lang || currentLang);
    var h = ((Number(hour24) % 24) + 24) % 24;
    var h12 = h % 12 || 12;
    if (l === 'hi') {
      var p = 'सुबह';
      if (h >= 12 && h < 17) p = 'दोपहर';
      else if (h >= 17 && h < 21) p = 'शाम';
      else if (h >= 21 || h < 5) p = 'रात';
      return p + ' ' + h12 + ' बजे';
    }
    return h12 + ':00 ' + (h >= 12 ? 'PM' : 'AM');
  }

  function formatElapsed(ms, lang) {
    var l = normalizeLang(lang || currentLang);
    var totalMins = Math.max(1, Math.round(ms / 60000));
    if (totalMins < 60) {
      if (l === 'hi') return totalMins + ' मिनट';
      return totalMins === 1 ? '1 minute' : totalMins + ' minutes';
    }
    var hours = Math.floor(totalMins / 60);
    var remMins = totalMins % 60;
    if (hours < 24) {
      if (l === 'hi') {
        if (remMins >= 15) return hours + ' घंटे ' + remMins + ' मिनट';
        return hours === 1 ? '1 घंटा' : hours + ' घंटे';
      }
      if (remMins >= 15) return hours + ' hr ' + remMins + ' min';
      return hours === 1 ? '1 hour' : hours + ' hours';
    }
    var days = Math.floor(hours / 24);
    if (l === 'hi') return days + ' दिन';
    return days === 1 ? '1 day' : days + ' days';
  }

  function formatDateTime(ts, lang) {
    var l = normalizeLang(lang || currentLang);
    var d = new Date(ts);
    var now = new Date();
    var sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();

    var yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    var isYest =
      d.getFullYear() === yest.getFullYear() &&
      d.getMonth() === yest.getMonth() &&
      d.getDate() === yest.getDate();

    var timePart = formatTime(d, l);
    if (sameDay) return t('hist_today', null, l) + ' • ' + timePart;
    if (isYest) return t('hist_yesterday', null, l) + ' • ' + timePart;

    var monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var monthsHi = ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुल', 'अग', 'सित', 'अक्टू', 'नव', 'दिस'];
    var mLabel = l === 'hi' ? monthsHi[d.getMonth()] : monthsEn[d.getMonth()];
    return d.getDate() + ' ' + mLabel + ' • ' + timePart;
  }

  /* ------------------------------------------------------------------------
     6. DYNAMIC AUTO CALL-NAME CHIP GENERATOR (PURE EN & PURE HI)
     ------------------------------------------------------------------------ */
  function generateCallNameChips(rawName, lang) {
    var l = normalizeLang(lang || currentLang);
    var clean = String(rawName || '').trim().replace(/\s+/g, ' ');
    var chips = [];

    if (!clean) {
      if (l === 'hi') {
        return ['मित्र', 'सर', 'मैम', 'दोस्त'];
      }
      return ['Friend', 'Sir', 'Ma\'am'];
    }

    /* Use first word cleanly if user typed full name, while also keeping clean display */
    var first = clean.split(' ')[0];
    if (l === 'hi') {
      chips = [
        first,
        first + ' सर',
        first + ' जी',
        first + ' भाई',
        first + ' मैम',
        'प्रिय ' + first,
        'दोस्त'
      ];
    } else {
      chips = [
        first,
        first + ' Sir',
        first + ' Ma\'am',
        'Dear ' + first,
        first + ' Ji',
        'Brother ' + first,
        'Friend'
      ];
    }

    /* Deduplicate safely */
    var seen = Object.create(null);
    return chips.filter(function (item) {
      var k = item.toLowerCase();
      if (seen[k]) return false;
      seen[k] = true;
      return true;
    });
  }

  /* ------------------------------------------------------------------------
     7. PUBLIC API METHODS
     ------------------------------------------------------------------------ */
  function t(key, vars, lang) {
    var l = normalizeLang(lang || currentLang);
    var dict = UI[l] || UI[DEFAULT_LANG];
    var raw = dict[key];
    if (raw === undefined) {
      raw = UI[DEFAULT_LANG][key];
    }
    if (raw === undefined) return key;
    return vars ? interpolate(raw, vars) : raw;
  }

  function setLang(lang) {
    currentLang = normalizeLang(lang);
    if (global.document && global.document.documentElement) {
      global.document.documentElement.setAttribute('lang', currentLang);
    }
    return currentLang;
  }

  function getLang() {
    return currentLang;
  }

  function applyToDOM(root) {
    var scope = root || global.document;
    if (!scope) return;

    var nodes = scope.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var key = el.getAttribute('data-i18n');
      if (!key) continue;
      var val = t(key);
      if (TRUSTED_HTML_KEYS[key]) {
        el.innerHTML = val;
      } else {
        el.textContent = val;
      }
    }

    var phNodes = scope.querySelectorAll('[data-i18n-placeholder]');
    for (var j = 0; j < phNodes.length; j++) {
      var pEl = phNodes[j];
      var pKey = pEl.getAttribute('data-i18n-placeholder');
      if (pKey) {
        pEl.setAttribute('placeholder', t(pKey));
      }
    }

    /* Sync language pills (EN | हि) across header & onboarding */
    var langOpts = scope.querySelectorAll('[data-lang-label]');
    for (var k = 0; k < langOpts.length; k++) {
      var opt = langOpts[k];
      var optLang = opt.getAttribute('data-lang-label');
      opt.classList.toggle('is-active', optLang === currentLang);
    }

    /* Sync settings segmented buttons */
    var segBtns = scope.querySelectorAll('[data-set-lang]');
    for (var s = 0; s < segBtns.length; s++) {
      var sb = segBtns[s];
      sb.classList.toggle('is-active', sb.getAttribute('data-set-lang') === currentLang);
    }
  }

  function getVoiceScript(eventName, ctx, lang) {
    var l = normalizeLang(lang || currentLang);
    var poolGroup = VOICE_POOLS[l] || VOICE_POOLS[DEFAULT_LANG];
    var arr = poolGroup[eventName] || VOICE_POOLS[DEFAULT_LANG][eventName];
    if (!arr || !arr.length) return '';

    var safeCtx = Object.assign(
      {
        callName: l === 'hi' ? 'मित्र' : 'Friend',
        score: 0,
        delta: 0
      },
      ctx || {}
    );
    if (!String(safeCtx.callName || '').trim()) {
      safeCtx.callName = l === 'hi' ? 'मित्र' : 'Friend';
    }

    var template = pickNonRepeating(l + ':' + eventName, arr);
    return interpolate(template, safeCtx);
  }

  function buildNotificationMessage(ctx, lang) {
    var l = normalizeLang(lang || currentLang);
    var templates = NOTIF_TEMPLATES[l] || NOTIF_TEMPLATES[DEFAULT_LANG];
    var now = (ctx && ctx.now instanceof Date) ? ctx.now : new Date();
    var slotType = (ctx && ctx.slotType) ? ctx.slotType : (now.getHours() < 11 ? 'morning' : (now.getHours() >= 19 ? 'evening' : 'day'));
    var callName = (ctx && ctx.callName && String(ctx.callName).trim())
      ? String(ctx.callName).trim()
      : (l === 'hi' ? 'मित्र' : 'Friend');

    var elapsedText = '';
    var hasLast = Boolean(ctx && ctx.lastCheckAt && now.getTime() > ctx.lastCheckAt);
    if (hasLast) {
      elapsedText = formatElapsed(now.getTime() - ctx.lastCheckAt, l);
    }

    var vars = {
      callName: callName,
      time: formatTime(now, l),
      elapsed: elapsedText || (l === 'hi' ? 'कुछ घंटे' : 'a few hours')
    };

    var titleKey = 'title_day';
    var poolKey = 'day_no_last';
    if (slotType === 'morning') {
      titleKey = 'title_morning';
      poolKey = 'morning';
    } else if (slotType === 'evening') {
      titleKey = 'title_evening';
      poolKey = 'evening';
    } else {
      titleKey = 'title_day';
      poolKey = hasLast ? 'day_with_last' : 'day_no_last';
    }

    var bodyTemplate = pickNonRepeating('notif:' + l + ':' + poolKey, templates[poolKey]);
    return {
      title: interpolate(templates[titleKey], vars),
      body: interpolate(bodyTemplate, vars)
    };
  }

  function getTrustContent(docKey, lang) {
    var l = normalizeLang(lang || currentLang);
    var group = TRUST_DOCS[l] || TRUST_DOCS[DEFAULT_LANG];
    return group[docKey] || TRUST_DOCS[DEFAULT_LANG][docKey] || null;
  }

  function getModeLabel(mode, lang) {
    var map = {
      office: 'mode_office_full',
      gamer: 'mode_gamer_full',
      night: 'mode_night_full'
    };
    return t(map[mode] || 'mode_office_full', null, lang);
  }

  function getScoreStatusInfo(score, lang) {
    var s = Number(score) || 0;
    if (s >= 85) {
      return { label: t('test_status_sharp', null, lang), tier: 'high' };
    }
    if (s >= 72) {
      return { label: t('test_status_fresh', null, lang), tier: 'high' };
    }
    if (s >= 55) {
      return { label: t('test_status_mild', null, lang), tier: 'mid' };
    }
    return { label: t('test_status_strained', null, lang), tier: 'low' };
  }

  global.OpticI18n = {
    DEFAULT_LANG: DEFAULT_LANG,
    SUPPORTED_LANGS: SUPPORTED_LANGS,
    getLang: getLang,
    setLang: setLang,
    t: t,
    applyToDOM: applyToDOM,
    generateCallNameChips: generateCallNameChips,
    getVoiceScript: getVoiceScript,
    buildNotificationMessage: buildNotificationMessage,
    getTrustContent: getTrustContent,
    getModeLabel: getModeLabel,
    getScoreStatusInfo: getScoreStatusInfo,
    getTimeOfDay: getTimeOfDay,
    formatTime: formatTime,
    formatHourLabel: formatHourLabel,
    formatElapsed: formatElapsed,
    formatDateTime: formatDateTime,
    /* Exposed strictly for diagnostics/extensibility */
    _UI: UI,
    _VOICE_POOLS: VOICE_POOLS
  };
})(window);
