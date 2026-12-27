import { model, Schema } from 'mongoose';

const pendingSchema = new Schema(
  {
    confirmationId: { type: String, required: true },
    previewTurn: { type: Number, required: true },
    liveTurn: { type: Number, required: true }, // last turn that kept this preview alive
    total: { type: Number, required: true },
    highValue: { type: Boolean, required: true },
    yes: { type: Number, required: true }, // consecutive confirming messages
  },
  { _id: false },
);

/** Genie's order gate. Server-side, so chat history from the browser can't forge it. */
const chatStateSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  chatId: { type: String, default: '' },
  lastMessageId: { type: String, default: '' },
  turn: { type: Number, default: 0 },
  maxTotal: { type: Number, default: null }, // spending limit stated in this chat
  pending: { type: pendingSchema, default: null },
});

export const ChatState = model('ChatState', chatStateSchema);
