/**
 * Lightweight BCP-47 localization driven exclusively by ytgame.system.getLanguage().
 * Never reads navigator.language and never persists locale in cloud save.
 */

export type SupportedLang = 'en' | 'es' | 'fr' | 'de' | 'pt' | 'ja' | 'ko' | 'zh' | 'hi';

export interface UiStrings {
  play: string;
  playDaily: string;
  playAgain: string;
  retryDaily: string;
  soundOn: string;
  soundOff: string;
  mantraOn: string;
  mantraOff: string;
  mantraHudOn: string;
  mantraHudOff: string;
  secondWindAd: string;
  adLoading: string;
  adUnavailable: string;
  adNotEarned: string;
  secondWindToast: string;
  pausedTitle: string;
  pausedSubtitle: string;
  resume: string;
  leaderboardTitle: string;
  newBest: string;
  newDailyBest: string;
  controlHint: string;
}

const STRINGS: Record<SupportedLang, UiStrings> = {
  en: {
    play: 'Play',
    playDaily: 'Play Daily Trial',
    playAgain: 'Play Again',
    retryDaily: 'Retry Daily Trial',
    soundOn: 'Sound On',
    soundOff: 'Sound Off',
    mantraOn: 'Mantra Mode: On',
    mantraOff: 'Mantra Mode: Off',
    mantraHudOn: 'Mantra: On',
    mantraHudOff: 'Mantra: Off',
    secondWindAd: 'Second Wind (Watch Ad)',
    adLoading: 'Loading Ad...',
    adUnavailable: 'Ad unavailable right now',
    adNotEarned: 'Watch full ad to earn Second Wind',
    secondWindToast: 'Second Wind Granted • Bells Elevated & Ward Active!',
    pausedTitle: 'Sanctuary Paused',
    pausedSubtitle: 'The temple bells await your return.',
    resume: 'Resume',
    leaderboardTitle: 'Temple Leaderboard',
    newBest: 'New Best',
    newDailyBest: 'New Daily Best',
    controlHint: 'Hold to Attract • Release to Repel • Awaken Upper Mystic Altars with Bell Chords',
  },
  es: {
    play: 'Jugar',
    playDaily: 'Jugar Prueba Diaria',
    playAgain: 'Jugar de nuevo',
    retryDaily: 'Reintentar Diaria',
    soundOn: 'Sonido: Sí',
    soundOff: 'Sonido: No',
    mantraOn: 'Modo Mantra: Sí',
    mantraOff: 'Modo Mantra: No',
    mantraHudOn: 'Mantra: Sí',
    mantraHudOff: 'Mantra: No',
    secondWindAd: 'Segundo Aliento (Anuncio)',
    adLoading: 'Cargando anuncio...',
    adUnavailable: 'Anuncio no disponible ahora',
    adNotEarned: 'Mira el anuncio completo para continuar',
    secondWindToast: '¡Segundo Aliento! Campanas elevadas y escudo activo',
    pausedTitle: 'Santuario en Pausa',
    pausedSubtitle: 'Las campanas esperan tu regreso.',
    resume: 'Reanudar',
    leaderboardTitle: 'Clasificación del Templo',
    newBest: 'Nuevo Récord',
    newDailyBest: 'Récord Diario',
    controlHint: 'Mantén para Atraer • Suelta para Repeler • Despierta Altares Místicos',
  },
  fr: {
    play: 'Jouer',
    playDaily: 'Défi Quotidien',
    playAgain: 'Rejouer',
    retryDaily: 'Réessayer le Défi',
    soundOn: 'Son : Activé',
    soundOff: 'Son : Coupé',
    mantraOn: 'Mode Mantra : Oui',
    mantraOff: 'Mode Mantra : Non',
    mantraHudOn: 'Mantra : Oui',
    mantraHudOff: 'Mantra : Non',
    secondWindAd: 'Second Souffle (Pub)',
    adLoading: 'Chargement...',
    adUnavailable: 'Publicité indisponible',
    adNotEarned: 'Regardez la pub pour continuer',
    secondWindToast: 'Second Souffle ! Cloches élevées et bouclier actif',
    pausedTitle: 'Sanctuaire en Pause',
    pausedSubtitle: 'Les cloches attendent votre retour.',
    resume: 'Reprendre',
    leaderboardTitle: 'Classement du Temple',
    newBest: 'Nouveau Record',
    newDailyBest: 'Record Quotidien',
    controlHint: 'Maintenir pour Attirer • Relâcher pour Repousser',
  },
  de: {
    play: 'Spielen',
    playDaily: 'Tagesprüfung',
    playAgain: 'Nochmal spielen',
    retryDaily: 'Tagesprüfung erneut',
    soundOn: 'Ton: An',
    soundOff: 'Ton: Aus',
    mantraOn: 'Mantra-Modus: An',
    mantraOff: 'Mantra-Modus: Aus',
    mantraHudOn: 'Mantra: An',
    mantraHudOff: 'Mantra: Aus',
    secondWindAd: 'Zweite Chance (Werbung)',
    adLoading: 'Werbung lädt...',
    adUnavailable: 'Werbung derzeit nicht verfügbar',
    adNotEarned: 'Werbung komplett ansehen für Zweite Chance',
    secondWindToast: 'Zweite Chance! Glocken angehoben & Schutz aktiv',
    pausedTitle: 'Tempel pausiert',
    pausedSubtitle: 'Die Glocken warten auf deine Rückkehr.',
    resume: 'Weiter',
    leaderboardTitle: 'Tempel-Bestenliste',
    newBest: 'Neuer Rekord',
    newDailyBest: 'Tagesrekord',
    controlHint: 'Halten zum Anziehen • Loslassen zum Abstoßen',
  },
  pt: {
    play: 'Jogar',
    playDaily: 'Desafio Diário',
    playAgain: 'Jogar Novamente',
    retryDaily: 'Repetir Desafio',
    soundOn: 'Som: Ligado',
    soundOff: 'Som: Desligado',
    mantraOn: 'Modo Mantra: Sim',
    mantraOff: 'Modo Mantra: Não',
    mantraHudOn: 'Mantra: Sim',
    mantraHudOff: 'Mantra: Não',
    secondWindAd: 'Segunda Chance (Anúncio)',
    adLoading: 'Carregando...',
    adUnavailable: 'Anúncio indisponível agora',
    adNotEarned: 'Assista ao anúncio completo para continuar',
    secondWindToast: 'Segunda Chance! Sinos elevados e escudo ativo',
    pausedTitle: 'Santuário Pausado',
    pausedSubtitle: 'Os sinos aguardam seu retorno.',
    resume: 'Continuar',
    leaderboardTitle: 'Placar do Templo',
    newBest: 'Novo Recorde',
    newDailyBest: 'Recorde Diário',
    controlHint: 'Segure para Atrair • Solte para Repelir',
  },
  ja: {
    play: 'プレイ',
    playDaily: 'デイリー試練',
    playAgain: 'もう一度プレイ',
    retryDaily: 'デイリー再挑戦',
    soundOn: 'サウンド: オン',
    soundOff: 'サウンド: オフ',
    mantraOn: 'マントラ: オン',
    mantraOff: 'マントラ: オフ',
    mantraHudOn: 'マントラ: オン',
    mantraHudOff: 'マントラ: オフ',
    secondWindAd: '復活する（広告視聴）',
    adLoading: '広告を読み込み中...',
    adUnavailable: '現在広告を利用できません',
    adNotEarned: '復活するには広告を最後まで視聴してください',
    secondWindToast: '復活しました！鐘を浮上・護符発動',
    pausedTitle: '一時停止中',
    pausedSubtitle: '寺院の鐘は静かに待っています。',
    resume: '再開',
    leaderboardTitle: '寺院ランキング',
    newBest: '自己ベスト',
    newDailyBest: 'デイリー新記録',
    controlHint: '長押しで引き寄せ・離して弾き返す',
  },
  ko: {
    play: '플레이',
    playDaily: '일일 시련',
    playAgain: '다시 플레이',
    retryDaily: '일일 시련 재도전',
    soundOn: '소리: 켜짐',
    soundOff: '소리: 꺼짐',
    mantraOn: '만트라 모드: 켜짐',
    mantraOff: '만트라 모드: 꺼짐',
    mantraHudOn: '만트라: 켜짐',
    mantraHudOff: '만트라: 꺼짐',
    secondWindAd: '부활하기 (광고)',
    adLoading: '광고 불러오는 중...',
    adUnavailable: '현재 광고를 사용할 수 없습니다',
    adNotEarned: '부활하려면 광고를 끝까지 시청하세요',
    secondWindToast: '부활 완료! 종 상승 및 보호막 활성',
    pausedTitle: '일시 정지',
    pausedSubtitle: '사원의 종이 기다리고 있습니다.',
    resume: '계속하기',
    leaderboardTitle: '사원 순위표',
    newBest: '신기록',
    newDailyBest: '일일 신기록',
    controlHint: '길게 눌러 끌어당기기 • 떼서 밀어내기',
  },
  zh: {
    play: '开始游戏',
    playDaily: '每日试炼',
    playAgain: '再玩一次',
    retryDaily: '重试每日试炼',
    soundOn: '声音：开',
    soundOff: '声音：关',
    mantraOn: '真言模式：开',
    mantraOff: '真言模式：关',
    mantraHudOn: '真言：开',
    mantraHudOff: '真言：关',
    secondWindAd: '再战一次（观看广告）',
    adLoading: '正在加载广告...',
    adUnavailable: '暂时无法播放广告',
    adNotEarned: '观看完整广告即可继续游戏',
    secondWindToast: '重振旗鼓！钟已升起，护盾激活',
    pausedTitle: '已暂停',
    pausedSubtitle: '古刹钟声静候归来。',
    resume: '继续',
    leaderboardTitle: '古刹排行榜',
    newBest: '新纪录',
    newDailyBest: '每日新纪录',
    controlHint: '按住吸引 • 松开排斥 • 鸣钟唤醒神秘祭坛',
  },
  hi: {
    play: 'खेलें',
    playDaily: 'दैनिक चुनौती खेलें',
    playAgain: 'फिर से खेलें',
    retryDaily: 'फिर से प्रयास करें',
    soundOn: 'ध्वनि: चालू',
    soundOff: 'ध्वनि: बंद',
    mantraOn: 'मंत्र मोड: चालू',
    mantraOff: 'मंत्र मोड: बंद',
    mantraHudOn: 'मंत्र: चालू',
    mantraHudOff: 'मंत्र: बंद',
    secondWindAd: 'दूसरा मौका (विज्ञापन)',
    adLoading: 'विज्ञापन लोड हो रहा है...',
    adUnavailable: 'विज्ञापन अभी उपलब्ध नहीं है',
    adNotEarned: 'दूसरा मौका पाने के लिए पूरा विज्ञापन देखें',
    secondWindToast: 'दूसरा मौका मिला! घंटियाँ सुरक्षित और कवच सक्रिय',
    pausedTitle: 'मंदिर रुका हुआ है',
    pausedSubtitle: 'घंटियाँ आपकी वापसी की प्रतीक्षा कर रही हैं।',
    resume: 'जारी रखें',
    leaderboardTitle: 'मंदिर लीडरबोर्ड',
    newBest: 'नया सर्वश्रेष्ठ',
    newDailyBest: 'दैनिक सर्वश्रेष्ठ',
    controlHint: 'आकर्षित करने के लिए दबाएँ • दूर भेजने के लिए छोड़ें',
  },
};

export function resolveSupportedLang(bcp47Tag: string): SupportedLang {
  const base = bcp47Tag.trim().toLowerCase().split(/[-_]/)[0];
  if (base in STRINGS) return base as SupportedLang;
  return 'en';
}

export function getUiStrings(bcp47Tag: string): UiStrings {
  return STRINGS[resolveSupportedLang(bcp47Tag)];
}
