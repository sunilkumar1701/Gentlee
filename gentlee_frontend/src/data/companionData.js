/**
 * Gentlee Companion Demo & Initial State Data
 * Styled strictly for Gentlee (calm, mindful, companion branding).
 */

export const USER_NAME = 'Sunil';
export const APP_NAME = 'Gentlee';

export const menuItems = [
  { id: 'new-chat', label: 'New chat', icon: 'plus' },
  { id: 'plugins', label: 'Plugins', icon: 'at-sign' },
  { id: 'divider', type: 'divider' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
  { id: 'account', label: 'Account', icon: 'user' },
  { id: 'performance', label: 'Performance', icon: 'line-chart' },
];

export const quickActions = [
  {
    id: 'summarize',
    label: 'Summarize page',
    icon: 'file-text',
    accentBg: '#E8F2FE',
    accentColor: '#2563EB',
    prompt: 'Please provide a calm, concise summary of this content with key insights.',
  },
  {
    id: 'plan',
    label: 'Create calm plan',
    icon: 'presentation',
    accentBg: '#F3E8FF',
    accentColor: '#7C3AED',
    prompt: 'Help me break down my day into a mindful, structured plan with gentle priorities.',
  },
  {
    id: 'reflection',
    label: 'Daily reflection',
    icon: 'line-chart',
    accentBg: '#E6FFFA',
    accentColor: '#0D9488',
    prompt: 'Guide me through a brief, calming daily reflection and highlight my achievements.',
  },
  {
    id: 'more-tools',
    label: 'More tools',
    icon: 'layout-grid',
    accentBg: '#EDF2F7',
    accentColor: '#4A5568',
  },
];

export const moreToolsCategories = [
  {
    id: 'mindful',
    title: 'Mindfulness & Wellbeing',
    tools: [
      { id: 'breath', label: 'Breathing timer', icon: 'sparkle', prompt: 'Guide me through a 2-minute 4-7-8 relaxing breathing session.' },
      { id: 'stress', label: 'Stress decompress', icon: 'smile', prompt: 'I feel a bit overwhelmed right now. Can we do a gentle grounding exercise?' },
      { id: 'gratitude', label: 'Gratitude journal', icon: 'file-text', prompt: 'Ask me three gentle questions to reflect on what I appreciate today.' },
      { id: 'sleep', label: 'Wind down story', icon: 'clock', prompt: 'Tell me a peaceful, relaxing bedtime story to unwind.' },
    ],
  },
  {
    id: 'productivity',
    title: 'Mindful Productivity',
    tools: [
      { id: 'focus', label: 'Focus companion', icon: 'clock', prompt: 'Help me set up a 25-minute calm focus block with one single goal.' },
      { id: 'notes', label: 'Summarize notes', icon: 'file-text', prompt: 'I will paste my rough notes. Turn them into clean bullet points with gentle action steps.' },
      { id: 'prioritize', label: 'Prioritize tasks', icon: 'layout-grid', prompt: 'Here are my tasks for today. Help me sort them by what matters most without stress.' },
      { id: 'email', label: 'Gentle email reply', icon: 'send', prompt: 'Help me draft a polite, warm, and professional response to an email.' },
    ],
  },
  {
    id: 'creative',
    title: 'Creative Writing',
    tools: [
      { id: 'ideas', label: 'Idea brainstorm', icon: 'sparkle', prompt: 'Let’s brainstorm 5 calm, creative ideas for my project.' },
      { id: 'outline', label: 'Story outline', icon: 'file-text', prompt: 'Help me outline a gentle narrative with a hopeful theme.' },
    ],
  },
];

export const initialProjects = [
  { id: 'proj-1', name: 'Personal Wellbeing' },
  { id: 'proj-2', name: 'Gentlee App Design' },
  { id: 'proj-3', name: 'Mindful Habits' },
];

export const companionOptions = [
  { id: 'gentle', label: 'Gentle', description: 'Answers and guidance only — no actions' },
  { id: 'agent', label: 'Agent', description: 'Answers, plans, and actions with your approval' },
];

// Legacy alias — preserved for any remaining imports that reference `agentOptions`
export const agentOptions = companionOptions;

export const modelOptions = [
  { id: 'auto', label: 'Gentlee Smart (Auto)', subtitle: 'Adapts to your device\'s capabilities', badge: 'Recommended', badgeColor: '#2B6CB0' },
  { id: 'flash', label: 'Gentlee Flash', subtitle: 'Faster replies · Lower CPU and RAM usage', badge: 'Fast', badgeColor: '#0D9488' },
  { id: 'deepmind', label: 'Gentlee DeepMind', subtitle: 'Higher-quality replies · More CPU and RAM usage', badge: 'High Quality', badgeColor: '#7C3AED' },
  { id: 'qwen25_trial', label: 'Qwen2.5 Trial', subtitle: 'Temporary local model evaluation', badge: 'Trial', badgeColor: '#2B6CB0' },
];

export const sampleChatHistory = [
  {
    id: 'chat-1',
    title: 'Morning intention & calm plan',
    dateGroup: 'Today',
    timestamp: Date.now() - 3600000 * 2,
    messages: [
      {
        id: 'msg-1',
        role: 'user',
        content: 'Good morning Gentlee! Can you help me set an intention for a calm and focused work day?',
        timestamp: Date.now() - 3600000 * 2,
      },
      {
        id: 'msg-2',
        role: 'assistant',
        content: 'Good morning Sunil! 🌸 It is wonderful to pause and begin with intention.\n\nHere is a gentle anchor for your day:\n\n**"One thing at a time, with ease and presence."**\n\n1. Pick your single most meaningful task for this morning.\n2. Allow yourself short breath breaks between focus blocks.\n3. Remember: progress happens through steady calm, not rushed stress.\n\nHow does that feel for your morning?',
        timestamp: Date.now() - 3600000 * 2 + 15000,
      },
    ],
  },
  {
    id: 'chat-2',
    title: 'Breathing exercise during break',
    dateGroup: 'Yesterday',
    timestamp: Date.now() - 86400000,
    messages: [
      {
        id: 'msg-201',
        role: 'user',
        content: 'Let’s do a quick breathing reset.',
        timestamp: Date.now() - 86400000,
      },
      {
        id: 'msg-202',
        role: 'assistant',
        content: 'Inhale gently for 4 counts...\nHold softly for 4 counts...\nExhale smoothly for 6 counts.\n\nRelease tension from your shoulders. You are doing great.',
        timestamp: Date.now() - 86400000 + 10000,
      },
    ],
  },
  {
    id: 'chat-3',
    title: 'Gentlee UI components review',
    dateGroup: 'Previous 7 days',
    timestamp: Date.now() - 86400000 * 3,
    messages: [
      {
        id: 'msg-301',
        role: 'user',
        content: 'Reviewing the new light blue and off-white design palette.',
        timestamp: Date.now() - 86400000 * 3,
      },
      {
        id: 'msg-302',
        role: 'assistant',
        content: 'The soft off-white surface paired with sky-blue accents creates a soothing, breathable experience for the user.',
        timestamp: Date.now() - 86400000 * 3 + 12000,
      },
    ],
  },
];

export const sampleArtifacts = [
  {
    id: 'art-1',
    title: 'Weekly Mindfulness Checklist',
    type: 'Document',
    category: 'Documents',
    date: 'Today',
    snippet: '7 daily micro-habits for stress reduction and mental clarity.',
  },
  {
    id: 'art-2',
    title: 'Gentlee Companion Design Tokens',
    type: 'Design',
    category: 'Designs',
    date: 'Yesterday',
    snippet: 'Color palette, typography scale, corner radii, and shadow tokens.',
  },
  {
    id: 'art-3',
    title: 'Breathing Cadence Script',
    type: 'Code',
    category: 'Code',
    date: '3 days ago',
    snippet: 'Reanimated timer hook with smooth easing curves.',
  },
];

export const samplePlugins = [
  {
    id: 'calm-audio',
    name: 'Gentle Ambience',
    description: 'Background rain, soft ocean waves, and forest soundscapes during chats.',
    category: 'Wellbeing',
    enabled: true,
    installed: true,
  },
  {
    id: 'calendar-sync',
    name: 'Mindful Calendar',
    description: 'Sync with Google Calendar to suggest calm breathers between meetings.',
    category: 'Productivity',
    enabled: true,
    installed: true,
  },
  {
    id: 'daily-journal',
    name: 'Gentle Journal',
    description: 'Auto-saves your key reflections and positive moments securely.',
    category: 'Notes',
    enabled: false,
    installed: true,
  },
  {
    id: 'task-companion',
    name: 'Gentle Habits',
    description: 'Track daily self-care streaks with encouraging nudges.',
    category: 'Habits',
    enabled: false,
    installed: false,
  },
];

export const sampleScheduledTasks = [
  {
    id: 'task-1',
    title: 'Morning Intention Nudge',
    cadence: 'Daily at 8:30 AM',
    description: 'A brief, positive prompt to help you start your morning peacefully.',
    active: true,
  },
  {
    id: 'task-2',
    title: 'Midday Mindful Breathing',
    cadence: 'Weekdays at 1:30 PM',
    description: 'A 2-minute breathing reset to refresh your focus and energy.',
    active: true,
  },
  {
    id: 'task-3',
    title: 'Evening Gratitude Reflection',
    cadence: 'Daily at 9:00 PM',
    description: 'A gentle wrap-up to celebrate small wins and ease into rest.',
    active: false,
  },
];

