// Re-export everything from our standalone client
export type {
  WeixinMsg as WeixinMessage,
  MsgItem as MessageItem,
  ImageItem,
  VoiceItem,
  FileItem,
  VideoItem,
  CDNMedia,
} from "./client.js";
