import {
  blockedActionMessage,
  canExecuteAction,
} from './CompanionModeService';

// Both chat surfaces use the existing local demo replies until an AI backend is connected.
export async function requestChatReply(text, { companionMode }) {
  await new Promise(resolve => setTimeout(resolve, 700));

  if (/plan|schedule|todo|task/i.test(text)) {
    const plan =
      'Here is a calm, structured plan for your focus:\n\n1. Identify your single highest priority for the next hour.\n2. Work with a relaxed, steady pace without multitasking.\n3. Take a 5-minute stretch and water break.';
    return canExecuteAction(companionMode)
      ? plan + '\n\nWould you like me to set a gentle timer for you?'
      : plan + '\n\n*Tip: Switch to Agent mode if you’d like me to set a timer or take actions for you.*';
  }

  if (/breath|calm|relax|stress|anxious/i.test(text)) {
    return 'Let’s take a peaceful pause together:\n\n• Breathe in gently through your nose (count 1, 2, 3, 4)\n• Hold gently with ease (count 1, 2, 3, 4)\n• Exhale softly, letting tension leave your chest (count 1, 2, 3, 4, 5, 6)\n\nYou are in a safe, steady moment.';
  }

  if (/summar|note|read/i.test(text)) {
    return '**Gentle Summary:**\n\n• **Core Idea:** Mindful clarity comes from reducing noise and focusing on essential meaning.\n• **Key Takeaway:** Calm pacing enhances deep understanding and retention.\n\nWould you like me to extract specific action items?';
  }

  if (
    /set.*timer|set.*alarm|send.*email|call|open.*app|launch|toggle|turn.*on|turn.*off/i.test(text) &&
    !canExecuteAction(companionMode)
  ) {
    return blockedActionMessage() +
      '\n\nI can still help you think through what you need — just ask!';
  }

  return 'I am here with you. Let’s take things step-by-step with steady focus and calm awareness.\n\n**Mindful Step:**\nTake a gentle breath, relax your shoulders, and let me know how you’d like to begin.';
}
