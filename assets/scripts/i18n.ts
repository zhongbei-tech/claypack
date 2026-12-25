export type LangCode = 'zh' | 'en' | 'ja' | 'ko';

const DICT: Record<LangCode, Record<string, string>> = {
    zh: {
        title: '捏捏行李箱',
        level: '第 {n} 关',
        hint: '提示',
        reset: '重来',
        clearTitle: '完美塞满！',
        nextLevel: '下一关',
        replayAll: '再玩一次',
        tapRotate: '点击旋转 · 拖入箱内',
        timeUpTitle: '时间到！',
        addTime: '+60秒',
        selectLevel: '选择关卡',
        theme_travel: '复古旅行箱',
        theme_bento: '日式便当盒',
        theme_fridge: '冰箱整理盒',
        theme_bakery: '马卡龙甜品盒',
        theme_vanity: '少女梳妆盒',
        theme_stationery: '手账文具盒',
        nextThemeIn: '再过 {n} 关解锁：{theme}',
        newThemeNext: '下一关开启新主题：{theme}！',
        lockedNoRotate: '锁定方向 · 不可旋转',
        levelLocked: '请先通关前置关卡',
        adLoading: '广告准备中，请稍后再试',
        playContinue: '继续 · 第 {n} 关',
        pauseTitle: '已暂停',
        resume: '继续',
        home: '主页',
        settingsTitle: '设置',
        soundOn: '音效：开',
        soundOff: '音效：关',
        langName: '语言：中文',
        privacyTitle: '隐私政策',
        dataOptions: '数据选项',
        gotIt: '我知道了',
        privacyBody:
            '无需注册，存档保存在设备上。\n\n您可自愿观看 AdMob 激励视频获取帮助。广告服务可能处理设备标识、IP 地址、互动与诊断信息。\n\n如有数据选项，您可分别授权 Firebase 使用游戏事件和设备信息改进体验，或收集崩溃报告排查故障。默认关闭，可随时更改。\n\n联系 hello@zhongbei.tech',
    },
    en: {
        title: 'ClayPack',
        level: 'LV {n}',
        hint: 'Hint',
        reset: 'Reset',
        clearTitle: 'Packed!',
        nextLevel: 'Next',
        replayAll: 'Replay',
        tapRotate: 'Tap to rotate · Drag to pack',
        timeUpTitle: "Time's Up!",
        addTime: '+60s',
        selectLevel: 'Levels',
        theme_travel: 'Vintage Suitcase',
        adLoading: 'Ad loading, please try again',
        theme_bento: 'Bento Box',
        theme_fridge: 'Fridge Bin',
        theme_bakery: 'Macaron Bakery Box',
        theme_vanity: 'Vanity Jewelry Box',
        theme_stationery: 'Stationery Tray',
        nextThemeIn: '{n} more to unlock: {theme}',
        newThemeNext: 'Next up: {theme}!',
        lockedNoRotate: 'Locked · No Rotate',
        levelLocked: 'Clear previous level to unlock',
        playContinue: 'Play · LV {n}',
        pauseTitle: 'Paused',
        resume: 'Resume',
        home: 'Home',
        settingsTitle: 'Settings',
        soundOn: 'Sound: ON',
        soundOff: 'Sound: OFF',
        langName: 'Language: English',
        privacyTitle: 'Privacy Policy',
        dataOptions: 'Data choices',
        gotIt: 'Got It',
        privacyBody:
            'No account needed. Saves stay on this device.\n\nOptional AdMob videos provide help. Ads may use device IDs, IP address, interactions and diagnostics.\n\nWhere available, Data choices lets you separately allow Firebase usage events and device info to improve play, or crash reports to fix errors. Both are off by default. Change anytime.\n\nContact hello@zhongbei.tech',
    },
    ja: {
        title: 'ぷにぷにパッキング',
        level: 'LV {n}',
        hint: 'ヒント',
        reset: 'やり直す',
        clearTitle: 'ぴったり収納！',
        nextLevel: '次へ',
        replayAll: 'もう一度',
        tapRotate: 'タップで回転・ドラッグで収納',
        timeUpTitle: '時間切れ！',
        addTime: '+60秒',
        selectLevel: 'ステージ選択',
        theme_travel: 'トランク',
        theme_bento: 'お弁当箱',
        theme_fridge: '冷蔵庫ケース',
        theme_bakery: 'スイーツギフト箱',
        theme_vanity: 'ドレッサーケース',
        theme_stationery: '文房具トレイ',
        nextThemeIn: 'あと{n}面で解放：{theme}',
        newThemeNext: '次は新テーマ：{theme}！',
        lockedNoRotate: '向き固定・回転不可',
        levelLocked: '前のステージをクリアして解放',
        playContinue: 'つづける · LV {n}',
        pauseTitle: '一時停止',
        resume: '再開',
        home: 'ホーム',
        settingsTitle: '設定',
        soundOn: 'サウンド：オン',
        soundOff: 'サウンド：オフ',
        langName: '言語：日本語',
        privacyTitle: 'プライバシーポリシー',
        dataOptions: 'データ設定',
        gotIt: '閉じる',
        privacyBody:
            '登録は不要です。セーブデータは端末に保存されます。\n\n任意の AdMob 動画でヒントなどを得られます。広告には端末 ID、IP アドレス、操作や診断情報が使われる場合があります。\n\nデータ設定がある場合は、Firebase による改善用の利用統計と端末情報、障害調査用のクラッシュ報告を個別に許可できます。初期設定はオフで、いつでも変更できます。\n\n連絡先 hello@zhongbei.tech',
    },
    ko: {
        title: '말랑 캐리어',
        level: 'LV {n}',
        hint: '힌트',
        reset: '초기화',
        clearTitle: '완벽 수납!',
        nextLevel: '다음',
        replayAll: '다시 하기',
        tapRotate: '탭하여 회전 · 드래그하여 수납',
        timeUpTitle: '시간 초과!',
        addTime: '+60초',
        selectLevel: '레벨 선택',
        theme_travel: '빈티지 캐리어',
        theme_bento: '도시락통',
        theme_fridge: '냉장고 정리함',
        theme_bakery: '마카롱 디저트함',
        theme_vanity: '파스텔 보석함',
        theme_stationery: '다꾸 문구함',
        nextThemeIn: '{n}판 후 해금: {theme}',
        newThemeNext: '다음 테마: {theme}!',
        lockedNoRotate: '방향 고정 · 회전 불가',
        levelLocked: '이전 레벨을 클리어해 주세요',
        playContinue: '계속 · LV {n}',
        pauseTitle: '일시정지',
        resume: '계속하기',
        home: '홈',
        settingsTitle: '설정',
        soundOn: '사운드: 켜짐',
        soundOff: '사운드: 꺼짐',
        langName: '언어: 한국어',
        privacyTitle: '개인정보 처리방침',
        dataOptions: '데이터 설정',
        gotIt: '확인',
        privacyBody:
            '가입이 필요 없으며 진행 상황은 기기에 저장됩니다.\n\n선택한 AdMob 보상형 광고로 도움을 받을 수 있습니다. 광고에 기기 ID, IP 주소, 상호작용 및 진단 정보가 사용될 수 있습니다.\n\n데이터 설정이 있는 경우 Firebase에 게임 개선용 사용 통계 및 기기 정보, 오류 해결용 비정상 종료 보고서를 각각 허용할 수 있습니다. 기본값은 꺼짐이며 언제든 변경할 수 있습니다.\n\n문의 hello@zhongbei.tech',
    },
};

export class I18n {
    private static lang: LangCode = I18n.detect();

    private static detect(): LangCode {
        try {
            const saved = localStorage.getItem('claypack_lang') as LangCode | null;
            if (saved && DICT[saved]) return saved;
        } catch {
            // ignore
        }
        const nav = (typeof navigator !== 'undefined' && navigator.language) ? navigator.language.toLowerCase() : 'zh';
        if (nav.startsWith('zh')) return 'zh';
        if (nav.startsWith('ja')) return 'ja';
        if (nav.startsWith('ko')) return 'ko';
        return 'en';
    }

    public static getLang(): LangCode {
        return this.lang;
    }

    public static cycleLang(): LangCode {
        const order: LangCode[] = ['zh', 'en', 'ja', 'ko'];
        const next = order[(order.indexOf(this.lang) + 1) % order.length];
        this.lang = next;
        try {
            localStorage.setItem('claypack_lang', next);
        } catch {
            // ignore
        }
        return next;
    }

    public static t(key: string, params?: Record<string, string | number>): string {
        let s = DICT[this.lang]?.[key] ?? DICT.en[key] ?? key;
        if (params) {
            for (const [k, v] of Object.entries(params)) {
                s = s.replace(`{${k}}`, String(v));
            }
        }
        return s;
    }
}
