import { useState, useRef, useCallback } from 'react';
import type { RecordingState } from '../types/audio';

interface UseAudioRecorderReturn {
    recordingState: RecordingState;
    audioBlob: Blob | null;
    audioDuration: number;
    mimeType: string;
    startRecording: () => Promise<void>;
    stopRecording: () => void;
    clearRecording: () => void;
    error: string | null;
}

export function useAudioRecorder(): UseAudioRecorderReturn {
    const [recordingState, setRecordingState] = useState<RecordingState>('idle');
    const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
    const [audioDuration, setAudioDuration] = useState(0);
    const [mimeType, setMimeType] = useState('');
    const [error, setError] = useState<string | null>(null);

    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const startTimeRef = useRef<number>(0);

    const getSupportedMimeType = useCallback((): string => {
        const types = [
            'audio/webm;codecs=opus',
            'audio/webm',
            'audio/mp4',
            'audio/ogg;codecs=opus',
            'audio/ogg',
        ];

        for (const type of types) {
            if (MediaRecorder.isTypeSupported(type)) {
                return type;
            }
        }

        return '';
    }, []);

    const startRecording = useCallback(async () => {
        try {
            setError(null);
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

            const supportedMimeType = getSupportedMimeType();
            if (!supportedMimeType) {
                throw new Error('No supported audio MIME type found');
            }

            const mediaRecorder = new MediaRecorder(stream, {
                mimeType: supportedMimeType,
            });

            chunksRef.current = [];
            startTimeRef.current = Date.now();

            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    chunksRef.current.push(event.data);
                }
            };

            mediaRecorder.onstop = () => {
                const duration = (Date.now() - startTimeRef.current) / 1000;
                const blob = new Blob(chunksRef.current, { type: supportedMimeType });

                setAudioBlob(blob);
                setAudioDuration(duration);
                setMimeType(supportedMimeType);
                setRecordingState('recorded');

                stream.getTracks().forEach(track => track.stop());
            };

            mediaRecorder.start();
            mediaRecorderRef.current = mediaRecorder;
            setRecordingState('recording');
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Failed to start recording';
            setError(errorMessage);
            setRecordingState('idle');
        }
    }, [getSupportedMimeType]);

    const stopRecording = useCallback(() => {
        if (mediaRecorderRef.current && recordingState === 'recording') {
            mediaRecorderRef.current.stop();
        }
    }, [recordingState]);

    const clearRecording = useCallback(() => {
        setAudioBlob(null);
        setAudioDuration(0);
        setMimeType('');
        setRecordingState('idle');
        setError(null);
        chunksRef.current = [];
    }, []);

    return {
        recordingState,
        audioBlob,
        audioDuration,
        mimeType,
        startRecording,
        stopRecording,
        clearRecording,
        error,
    };
}