import { useState } from 'react';
import { useAudioRecorder } from '../hooks/useAudioRecorder';
import { useAudioPlayback } from '../hooks/useAudioPlayback';
import { saveRecording } from '../services/indexedDB';
import type { AudioRecording } from '../types/audio';

interface AudioRecorderProps {
    onSave: (recording: AudioRecording) => void;
}

export function AudioRecorder({ onSave }: AudioRecorderProps) {
    const {
        recordingState,
        audioBlob,
        audioDuration,
        mimeType,
        startRecording,
        stopRecording,
        clearRecording,
        error,
    } = useAudioRecorder();

    const [audioUrl, setAudioUrl] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const { playbackState, currentTime, duration, play, pause, stop, seek } =
        useAudioPlayback(audioUrl);

    const handleStartRecording = async () => {
        if (audioUrl) {
            URL.revokeObjectURL(audioUrl);
            setAudioUrl(null);
        }
        await startRecording();
    };

    const handleStopRecording = () => {
        stopRecording();
    };

    const handleReRecord = () => {
        if (audioUrl) {
            URL.revokeObjectURL(audioUrl);
            setAudioUrl(null);
        }
        stop();
        clearRecording();
    };

    const handlePlay = () => {
        if (!audioUrl && audioBlob) {
            const url = URL.createObjectURL(audioBlob);
            setAudioUrl(url);
            // Play will happen via useEffect in useAudioPlayback
            setTimeout(() => play(), 100);
        } else {
            play();
        }
    };

    const handlePause = () => {
        pause();
    };

    const handleSave = async () => {
        if (!audioBlob) return;

        setIsSaving(true);
        try {
            const recording: AudioRecording = {
                id: `recording-${Date.now()}`,
                blob: audioBlob,
                mimeType,
                duration: audioDuration,
                timestamp: Date.now(),
                name: `Recording ${new Date().toLocaleString()}`,
            };

            await saveRecording(recording);
            onSave(recording);

            if (audioUrl) {
                URL.revokeObjectURL(audioUrl);
                setAudioUrl(null);
            }
            stop();
            clearRecording();
        } catch (err) {
            console.error('Failed to save recording:', err);
            alert('Failed to save recording. Please try again.');
        } finally {
            setIsSaving(false);
        }
    };

    const formatTime = (seconds: number): string => {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    return (
        <section
            aria-labelledby="recorder-heading"
            style={{
                border: '1px solid #ccc',
                padding: '1rem',
                marginBottom: '2rem',
            }}
        >
            <h2 id="recorder-heading" style={{ marginTop: 0 }}>
                Audio Recorder
            </h2>

            {error && (
                <div role="alert" style={{ color: 'red', marginBottom: '1rem' }}>
                    Error: {error}
                </div>
            )}

            <div style={{ marginBottom: '1rem' }}>
                {recordingState === 'idle' && (
                    <button
                        onClick={handleStartRecording}
                        style={{ padding: '0.5rem 1rem', marginRight: '0.5rem' }}
                        aria-label="Start recording"
                    >
                        Start Recording
                    </button>
                )}

                {recordingState === 'recording' && (
                    <>
                        <button
                            onClick={handleStopRecording}
                            style={{ padding: '0.5rem 1rem', marginRight: '0.5rem' }}
                            aria-label="Stop recording"
                        >
                            Stop Recording
                        </button>
                        <span aria-live="polite">Recording in progress...</span>
                    </>
                )}

                {recordingState === 'recorded' && (
                    <>
                        <button
                            onClick={handleReRecord}
                            style={{ padding: '0.5rem 1rem', marginRight: '0.5rem' }}
                            aria-label="Re-record audio"
                        >
                            Re-record
                        </button>

                        {playbackState === 'idle' || playbackState === 'paused' ? (
                            <button
                                onClick={handlePlay}
                                style={{ padding: '0.5rem 1rem', marginRight: '0.5rem' }}
                                aria-label="Play recording"
                            >
                                Play
                            </button>
                        ) : (
                            <button
                                onClick={handlePause}
                                style={{ padding: '0.5rem 1rem', marginRight: '0.5rem' }}
                                aria-label="Pause playback"
                            >
                                Pause
                            </button>
                        )}

                        <button
                            onClick={handleSave}
                            disabled={isSaving}
                            style={{ padding: '0.5rem 1rem' }}
                            aria-label="Save recording"
                        >
                            {isSaving ? 'Saving...' : 'Save'}
                        </button>
                    </>
                )}
            </div>

            {recordingState === 'recorded' && (
                <div style={{ marginTop: '1rem' }}>
                    <div style={{ marginBottom: '0.5rem' }}>
                        <span aria-live="polite">
                            {formatTime(currentTime)} / {formatTime(duration)}
                        </span>
                    </div>
                    <input
                        type="range"
                        min="0"
                        max={duration || 0}
                        value={currentTime}
                        onChange={(e) => seek(Number(e.target.value))}
                        style={{ width: '100%' }}
                        aria-label="Seek audio position"
                        aria-valuemin={0}
                        aria-valuemax={duration}
                        aria-valuenow={currentTime}
                        aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
                    />
                </div>
            )}
        </section>
    );
}