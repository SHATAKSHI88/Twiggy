import mongoose from 'mongoose';
import { mongoUri } from './config.js';

export const connectDb = () => mongoose.connect(mongoUri());
export const disconnectDb = () => mongoose.disconnect();
