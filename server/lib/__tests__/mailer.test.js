const mockSend = jest.fn();
jest.mock('nodemailer', () => ({ createTransport: () => ({ sendMail: mockSend }) }));
const { sendMail } = require('../mailer');
const originalEnv = process.env;
beforeEach(() => {
  process.env = { ...originalEnv, MAIL_USER: 'mock', MAIL_APP_PASSWORD: 'mock', MAIL_TO: '' };
});
afterEach(() => { process.env = originalEnv; });

test('defaults to both staff mailboxes and detects partial rejection', async () => {
  mockSend.mockResolvedValueOnce({ rejected: [] }).mockResolvedValueOnce({ rejected: ['one'] });
  expect((await sendMail({ subject: 'sample', text: 'mock' })).sent).toBe(true);
  expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({
    to: ['tenting.kville@gmail.com', 'headlinemonitor@gmail.com'],
  }));
  expect((await sendMail({ subject: 'sample', text: 'mock' })).sent).toBe(false);
});
