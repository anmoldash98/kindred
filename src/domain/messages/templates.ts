export interface MessageTemplates {
  birthday: string;
  anniversary: string;
}

export const DEFAULT_MESSAGE_TEMPLATES: MessageTemplates = {
  birthday: 'Happy birthday, {firstName}! Hope you have an amazing day 🎉',
  anniversary: 'Happy anniversary, {firstName}! Hope you have a wonderful day 💙',
};
