export interface AudioRecording {
    id: string;
    blob: Blob;
    mimeType: string;
    duration: number;
    timestamp: number;
    name: string;
}

export interface AssemblyItem {
    recordingId: string;
    position: number;
}

export type RecordingState = 'idle' | 'recording' | 'recorded';
export type PlaybackState = 'idle' | 'playing' | 'paused';