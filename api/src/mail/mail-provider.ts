export const MAIL_PROVIDER = Symbol('MAIL_PROVIDER');

/** An image inside the mail, which the HTML version shows with `<img src="cid:…">`. */
export interface MailImage {
  cid: string;
  filename: string;
  contentType: string;
  content: Buffer;
}

export interface MailMessage {
  /** One plain address, without a display name. */
  to: string;
  subject: string;
  text: string;
  html: string;
  images: MailImage[];
}

/** Implement this and change the binding in MailModule to deliver mail another way. */
export interface MailProvider {
  /** Resolves once the message is handed over, and rejects when that fails. */
  send(message: MailMessage): Promise<void>;
}
