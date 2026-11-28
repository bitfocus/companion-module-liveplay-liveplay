/**
 * Button labels in the operator's language.
 *
 * GENERATED FILE — do not edit by hand. Regenerate with:
 *     python tools/gen-locale.py <path-to>/liveplay/client/locales
 *
 * Strings are lifted verbatim from the LivePlay client's own locale files
 * so a Companion button and the on-screen control it mirrors are worded
 * identically. The active locale comes from the server (`ui.locale` in the
 * state summary), so changing the language in LivePlay relabels the
 * Stream Deck too.
 *
 * "GO", "PANIC" and "LIMITER" stay in English on purpose: they are the
 * industry terms operators look for, and they fit a 72 px button in a way
 * the translated phrases do not.
 */

/** The label set every locale provides (English is the complete reference). */
export type LocaleStrings = {
	go: string
	panic: string
	limiter: string
	playNext: string
	stopAll: string
	stopCurrent: string
	upNext: string
	playing: string
	preview: string
	selectUp: string
	selectDown: string
	playSelected: string
	setAsNext: string
	showMode: string
	master: string
	slot: string
	pause: string
	resume: string
}

const EN: LocaleStrings = {
	go: 'GO',
	panic: 'PANIC',
	limiter: 'LIMITER',
	playNext: 'Play Next',
	stopAll: 'Stop All',
	stopCurrent: 'Stop Current Cue',
	upNext: 'Up Next',
	playing: 'Playing',
	preview: 'Preview',
	selectUp: 'Select Up',
	selectDown: 'Select Down',
	playSelected: 'Play Selected',
	setAsNext: 'Set As Next',
	showMode: 'Show Mode',
	master: 'Master',
	slot: 'Slot',
	pause: 'Pause',
	resume: 'Resume',
}

/** Per-locale overrides; anything missing falls back to English. */
const TABLES: Record<string, Partial<LocaleStrings>> = {
	ar: {
		playNext: 'تشغيل التالي',
		stopAll: 'إيقاف الكل',
		stopCurrent: 'إيقاف الإشارة الحالية',
		upNext: 'التالي',
		playing: 'قيد التشغيل',
		preview: 'معاينة',
		selectUp: 'اختيار للأعلى',
		selectDown: 'اختيار للأسفل',
		playSelected: 'تشغيل المحدد',
		setAsNext: 'تعيين كالتالي',
		showMode: 'وضع العرض',
		slot: 'الفتحة',
		pause: 'إيقاف مؤقت',
		resume: 'استئناف',
	},
	bn: {
		playNext: 'পরবর্তী চালান',
		stopAll: 'সব থামান',
		stopCurrent: 'বর্তমান কিউ থামান',
		upNext: 'পরবর্তী',
		playing: 'চলছে',
		preview: 'প্রিভিউ',
		selectUp: 'উপরে নির্বাচন করুন',
		selectDown: 'নিচে নির্বাচন করুন',
		playSelected: 'নির্বাচিত চালান',
		setAsNext: 'পরবর্তী হিসেবে সেট করুন',
		showMode: 'শো মোড',
		master: 'মাস্টার',
		slot: 'স্লট',
		pause: 'বিরতি',
		resume: 'আবার চালান',
	},
	de: {
		playNext: 'Nächstes abspielen',
		stopAll: 'Alle stoppen',
		stopCurrent: 'Aktuellen Cue stoppen',
		upNext: 'Als Nächstes',
		playing: 'Läuft',
		preview: 'Vorhören',
		selectUp: 'Auswahl nach oben',
		selectDown: 'Auswahl nach unten',
		playSelected: 'Ausgewähltes abspielen',
		setAsNext: 'Als Nächstes vormerken',
		showMode: 'Show-Modus',
		pause: 'Pausieren',
		resume: 'Fortsetzen',
	},
	el: {
		playNext: 'Αναπαραγωγή επόμενου',
		stopAll: 'Διακοπή όλων',
		stopCurrent: 'Διακοπή τρέχοντος cue',
		upNext: 'Ακολουθεί',
		playing: 'Παίζει',
		preview: 'Προακρόαση',
		selectUp: 'Επιλογή προς τα πάνω',
		selectDown: 'Επιλογή προς τα κάτω',
		playSelected: 'Αναπαραγωγή επιλεγμένου',
		setAsNext: 'Ορισμός ως επόμενο',
		showMode: 'Λειτουργία εκδήλωσης',
		slot: 'Θέση',
		pause: 'Παύση',
		resume: 'Συνέχιση',
	},
	es: {
		playNext: 'Reproducir siguiente',
		stopAll: 'Detener todo',
		stopCurrent: 'Detener el cue actual',
		upNext: 'A continuación',
		playing: 'Reproduciendo',
		preview: 'Preescucha',
		selectUp: 'Seleccionar arriba',
		selectDown: 'Seleccionar abajo',
		playSelected: 'Reproducir seleccionado',
		setAsNext: 'Marcar como siguiente',
		showMode: 'Modo espectáculo',
		slot: 'Ranura',
		pause: 'Pausar',
		resume: 'Reanudar',
	},
	fa: {
		playNext: 'پخش بعدی',
		stopAll: 'توقف همه',
		stopCurrent: 'توقف کیو فعلی',
		upNext: 'بعدی',
		playing: 'در حال پخش',
		preview: 'پیش‌شنود',
		selectUp: 'انتخاب بالا',
		selectDown: 'انتخاب پایین',
		playSelected: 'پخش انتخاب‌شده',
		setAsNext: 'تنظیم به‌عنوان بعدی',
		showMode: 'حالت اجرا',
		slot: 'اسلات',
		pause: 'مکث',
		resume: 'ادامه',
	},
	fr: {
		playNext: 'Lire le suivant',
		stopAll: 'Tout arrêter',
		stopCurrent: 'Arrêter le cue en cours',
		upNext: 'À suivre',
		playing: 'En lecture',
		preview: 'Pré-écoute',
		selectUp: 'Sélectionner vers le haut',
		selectDown: 'Sélectionner vers le bas',
		playSelected: 'Lire la sélection',
		setAsNext: 'Placer en « À suivre »',
		showMode: 'Mode spectacle',
		slot: 'Emplacement',
		resume: 'Reprendre',
	},
	hi: {
		playNext: 'अगला चलाएं',
		stopAll: 'सभी रोकें',
		stopCurrent: 'वर्तमान क्यू रोकें',
		upNext: 'अगला',
		playing: 'चल रहा है',
		preview: 'प्रीव्यू',
		selectUp: 'ऊपर चुनें',
		selectDown: 'नीचे चुनें',
		playSelected: 'चयनित चलाएं',
		setAsNext: 'अगला बनाएँ',
		showMode: 'शो मोड',
		master: 'मास्टर',
		slot: 'स्लॉट',
		pause: 'पॉज़',
		resume: 'फिर चलाएँ',
	},
	it: {
		playNext: 'Riproduci successivo',
		stopAll: 'Ferma tutto',
		stopCurrent: 'Ferma il cue corrente',
		upNext: 'Prossimo',
		playing: 'In riproduzione',
		preview: 'Preascolto',
		selectUp: 'Seleziona su',
		selectDown: 'Seleziona giù',
		playSelected: 'Riproduci selezionato',
		setAsNext: 'Imposta come prossimo',
		showMode: 'Modalità show',
		pause: 'Pausa',
		resume: 'Riprendi',
	},
	ja: {
		playNext: '次を再生',
		stopAll: 'すべて停止',
		stopCurrent: '現在のキューを停止',
		upNext: 'スタンバイ',
		playing: '再生中',
		preview: 'プレビュー',
		selectUp: '上を選択',
		selectDown: '下を選択',
		playSelected: '選択中を再生',
		setAsNext: 'スタンバイに設定',
		showMode: 'ショーモード',
		master: 'マスター',
		slot: 'スロット',
		pause: '一時停止',
		resume: '再開',
	},
	ko: {
		playNext: '다음 재생',
		stopAll: '모두 정지',
		stopCurrent: '현재 큐 정지',
		upNext: '대기',
		playing: '재생 중',
		preview: '미리 듣기',
		selectUp: '위로 선택',
		selectDown: '아래로 선택',
		playSelected: '선택 항목 재생',
		setAsNext: '대기로 설정',
		showMode: '쇼 모드',
		master: '마스터',
		slot: '슬롯',
		pause: '일시정지',
		resume: '재개',
	},
	no: {
		playNext: 'Spill neste',
		stopAll: 'Stopp alt',
		stopCurrent: 'Stopp gjeldende cue',
		upNext: 'Står for tur',
		playing: 'Spiller',
		preview: 'Forhåndslytting',
		selectUp: 'Velg opp',
		selectDown: 'Velg ned',
		playSelected: 'Spill valgt',
		setAsNext: 'Sett som neste',
		showMode: 'Showmodus',
		slot: 'Plass',
		resume: 'Fortsett',
	},
	pt: {
		playNext: 'Reproduzir seguinte',
		stopAll: 'Parar tudo',
		stopCurrent: 'Parar cue atual',
		upNext: 'A seguir',
		playing: 'A reproduzir',
		preview: 'Pré-escuta',
		selectUp: 'Selecionar acima',
		selectDown: 'Selecionar abaixo',
		playSelected: 'Reproduzir selecionado',
		setAsNext: 'Definir como seguinte',
		showMode: 'Modo espetáculo',
		pause: 'Pausar',
		resume: 'Retomar',
	},
	ro: {
		playNext: 'Redă următorul',
		stopAll: 'Oprește tot',
		stopCurrent: 'Oprește cue-ul curent',
		upNext: 'Următorul',
		playing: 'Se redă',
		preview: 'Preascultare',
		selectUp: 'Selectează în sus',
		selectDown: 'Selectează în jos',
		playSelected: 'Redă selecția',
		setAsNext: 'Setează ca următor',
		showMode: 'Mod spectacol',
		pause: 'Pauză',
		resume: 'Reia',
	},
	ru: {
		playNext: 'Воспроизвести следующий',
		stopAll: 'Остановить всё',
		stopCurrent: 'Остановить текущую реплику',
		upNext: 'На очереди',
		playing: 'Воспроизводится',
		preview: 'Прослушивание',
		selectUp: 'Выбрать выше',
		selectDown: 'Выбрать ниже',
		playSelected: 'Воспроизвести выбранное',
		setAsNext: 'Поставить следующим',
		showMode: 'Режим показа',
		slot: 'Слот',
		pause: 'Пауза',
		resume: 'Возобновить',
	},
	sq: {
		playNext: 'Luaj pasuesin',
		stopAll: 'Ndalo të gjitha',
		stopCurrent: 'Ndalo cue-n aktual',
		upNext: 'Në radhë',
		playing: 'Po luhet',
		preview: 'Paradëgjim',
		selectUp: 'Përzgjidh lart',
		selectDown: 'Përzgjidh poshtë',
		playSelected: 'Luaj të përzgjedhurin',
		setAsNext: 'Cakto si pasues',
		showMode: 'Mënyra e shfaqjes',
		slot: 'Vendi',
		pause: 'Pauzë',
		resume: 'Vazhdo',
	},
	sv: {
		playNext: 'Spela nästa',
		stopAll: 'Stoppa allt',
		stopCurrent: 'Stoppa aktuell cue',
		upNext: 'Näst på tur',
		playing: 'Spelas',
		preview: 'Förlyssning',
		selectUp: 'Markera uppåt',
		selectDown: 'Markera nedåt',
		playSelected: 'Spela markerat',
		setAsNext: 'Sätt som nästa',
		showMode: 'Showläge',
		slot: 'Plats',
		pause: 'Paus',
		resume: 'Fortsätt',
	},
	tr: {
		playNext: 'Sonrakini oynat',
		stopAll: 'Tümünü durdur',
		stopCurrent: "Geçerli cue'yu durdur",
		upNext: 'Sıradaki',
		playing: 'Çalıyor',
		preview: 'Ön dinleme',
		selectUp: 'Yukarı seç',
		selectDown: 'Aşağı seç',
		playSelected: 'Seçileni oynat',
		setAsNext: 'Sıradaki yap',
		showMode: 'Gösteri Modu',
		slot: 'Yuva',
		pause: 'Duraklat',
		resume: 'Devam Et',
	},
	ur: {
		playNext: 'اگلا چلائیں',
		stopAll: 'سب روکیں',
		stopCurrent: 'موجودہ کیو روکیں',
		upNext: 'اگلا',
		playing: 'چل رہا ہے',
		preview: 'پری ویو',
		selectUp: 'اوپر منتخب کریں',
		selectDown: 'نیچے منتخب کریں',
		playSelected: 'منتخب کو چلائیں',
		setAsNext: 'اگلا بنائیں',
		showMode: 'شو موڈ',
		slot: 'سلاٹ',
		pause: 'موقوف کریں',
		resume: 'دوبارہ جاری کریں',
	},
	zh: {
		playNext: '播放下一个',
		stopAll: '全部停止',
		stopCurrent: '停止当前 Cue',
		upNext: '待播',
		playing: '正在播放',
		preview: '预听',
		selectUp: '向上选择',
		selectDown: '向下选择',
		playSelected: '播放所选',
		setAsNext: '设为待播',
		showMode: '演出模式',
		master: '主控',
		slot: '槽位',
		pause: '暂停',
		resume: '继续',
	},
}

/** Locale codes this module can label buttons in. */
export const SUPPORTED_LOCALES = [
	'en',
	'ar',
	'bn',
	'de',
	'el',
	'es',
	'fa',
	'fr',
	'hi',
	'it',
	'ja',
	'ko',
	'no',
	'pt',
	'ro',
	'ru',
	'sq',
	'sv',
	'tr',
	'ur',
	'zh',
] as const

/**
 * Label lookup for a locale code. Unknown codes (and the bare-language
 * prefix of a regional code, e.g. "pt-BR") degrade to English rather than
 * showing raw keys on a button mid-show.
 */
export function strings(locale: string | undefined): LocaleStrings {
	if (!locale) return EN
	// hasOwn, not a bare lookup: the locale code comes from the server, and
	// inherited names like "constructor" must not resolve to a table.
	if (Object.hasOwn(TABLES, locale)) return { ...EN, ...TABLES[locale] }
	const base = locale.split(/[-_]/)[0].toLowerCase()
	if (Object.hasOwn(TABLES, base)) return { ...EN, ...TABLES[base] }
	return EN
}
