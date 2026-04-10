import { createClient, LiveList, LiveMap } from '@liveblocks/client';
import { createRoomContext } from '@liveblocks/react';

export type Stroke = {
  id: string;
  points: { x: number; y: number }[];
  color: string;
  width: number;
  slideIndex: number;
};

type Presence = {
  cursor: { x: number; y: number } | null;
  name: string;
  avatar: string;
  role: string;
};

type Storage = {
  currentSlide: number;
  presenterId: string | null;             // userId — for name display
  presenterConnectionId: number | null;   // connectionId — for tab identity
  joined: LiveMap<string, number>;        // userId → joinTimestamp (ms)
  strokes: LiveList<Stroke>;
  slideOrder: string | null;              // JSON.stringify(number[]) — shared slide order
};

type UserMeta = {
  id: string;
  info: { name: string; avatar: string; role: string };
};

type RoomEvent = { type: 'CONFETTI'; seed: number };

const client = createClient({
  publicApiKey: import.meta.env.VITE_LIVEBLOCKS_PUBLIC_KEY,
});

export const {
  RoomProvider,
  useMyPresence,
  useUpdateMyPresence,
  useStorage,
  useMutation,
  useOthers,
  useSelf,
  useBroadcastEvent,
  useEventListener,
} = createRoomContext<Presence, Storage, UserMeta, RoomEvent>(client);
