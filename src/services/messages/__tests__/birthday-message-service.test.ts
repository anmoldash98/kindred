import {
  birthdayMessageFor,
  eventMessageFor,
  renderMessageTemplate,
} from '../birthday-message-service';

describe('birthday messages', () => {
  it('uses the contact first name in a warm editable draft', () => {
    expect(
      birthdayMessageFor({
        contactId: 'sarah',
        displayName: 'Sarah Chen',
        givenName: 'Sarah',
        importantDates: [],
      }),
    ).toBe('Happy birthday, Sarah! Hope you have an amazing day 🎉');
  });

  it('falls back to the first part of the display name', () => {
    expect(
      birthdayMessageFor({ contactId: 'dad', displayName: 'Dad', importantDates: [] }),
    ).toContain('Happy birthday, Dad!');
  });

  it('renders editable template placeholders', () => {
    const person = {
      contactId: 'sarah',
      displayName: 'Sarah Chen',
      givenName: 'Sarah',
      importantDates: [],
    };
    expect(renderMessageTemplate('Hi {firstName} — happy {event}! From {name}', person)).toBe(
      'Hi Sarah — happy birthday! From Sarah Chen',
    );
  });

  it('renders anniversary messages using the anniversary template', () => {
    const person = {
      contactId: 'sarah',
      displayName: 'Sarah Chen',
      givenName: 'Sarah',
      importantDates: [],
    };
    expect(eventMessageFor(person, 'anniversary')).toBe(
      'Happy anniversary, Sarah! Hope you have a wonderful day 💙',
    );
  });
});
