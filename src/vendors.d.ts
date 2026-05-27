declare module "qrcode-terminal" {
  export function generate(url: string, opts?: { small?: boolean }): void;
}
