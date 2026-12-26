// What the main process (src/main/video) says about videos it makes from storyboards (storyboard.ts).
import type { PictureRef, Shape, Storyboard } from './storyboard'

/** A picture that was accepted: Switchboard has a copy of its own, so the video can be made again later. */
export interface VideoPicture {
  ref: PictureRef
  /** The name its file had. */
  name: string
  w: number
  h: number
}

/** The video being made right now. There's never more than one. */
export interface VideoProgress {
  id: string
  /** The project, and the storyboard it's made from. */
  project: string
  storyboard: string
  title: string
  /** drawing: frame by frame. writing: putting the file together. */
  phase: 'drawing' | 'writing'
  frame: number
  frames: number
}

/** A finished video. The paths can go straight into a draft as its files. */
export interface VideoResult {
  id: string
  title: string
  /** MP4: H.264 with AAC sound, or Opus where the computer has no AAC. */
  video: string
  /** JPEG, 1280×720. */
  thumbnail: string
  /** .srt, or null when no scene has a caption. */
  captions: string | null
  /** JPEG: a late frame of each scene, when all of it is there, in their order. */
  sheet: string
  seconds: number
  bytes: number
  /** How long it took, in milliseconds. */
  took: number
  /** Something to know about it, for the user. */
  notes: string[]
}

/** A storyboard saved with a project, for the list. */
export interface VideoEntry {
  id: string
  title: string
  shape: Shape
  seconds: number
  scenes: number
  updatedAt: number
  /** Who changed it last: 'you', or somebody's name. */
  by: string
  /** The newest draft with one of its videos in it (OutreachState.drafts). */
  draft: string | null
  /** The last one that was made of it and is still there. */
  video: VideoResult | null
  /** It was changed since that video was made. */
  stale: boolean
}

/** One of them to work on. It can be unfinished: only api.videos.make() insists that it's whole. */
export interface VideoBoard extends Pick<VideoEntry, 'id' | 'draft' | 'video' | 'stale'> {
  /** One higher with every change. Give it back when you save. */
  rev: number
  storyboard: Storyboard
}

/** What the hidden page tells the main process at the end. Bytes are base64. */
export interface EncodedInfo {
  video: { description: string; color: { primaries: string | null; transfer: string | null; matrix: string | null; fullRange: boolean | null } | null }
  audio: { codec: 'aac' | 'opus'; description: string }
}
/** Size, whether it's a key frame, and how long it lasts: in frames of the video, or samples of the sound. */
export type SampleInfo = [size: number, key: 0 | 1, long: number]
