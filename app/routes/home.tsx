import { useState, useEffect, useCallback } from 'react';
import { AudioRecorder } from '../components/AudioRecorder';
import { AudioAssembly } from '../components/AudioAssembly';
import { getAllRecordings, initDB } from '../services/indexedDB';
import type { AudioRecording } from '../types/audio';

export function meta() {
	return [
		{ title: 'Audio Test' },
		{ name: 'description', content: 'Record and play audio' },
		{ tagName: "link", rel: "icon", href: "/favicon.ico" }
	];
}

export default function Home() {
	const [recordings, setRecordings] = useState<AudioRecording[]>([]);
	const [isLoading, setIsLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	const loadRecordings = useCallback(async () => {
		try {
			await initDB();
			const allRecordings = await getAllRecordings();
			setRecordings(allRecordings);
		} catch (err) {
			const errorMessage = err instanceof Error ? err.message : 'Failed to load recordings';
			setError(errorMessage);
		} finally {
			setIsLoading(false);
		}
	}, []);

	useEffect(() => {
		loadRecordings();
	}, [loadRecordings]);

	const handleSaveRecording = (recording: AudioRecording) => {
		setRecordings((prev) => [...prev, recording]);
	};

	const handleRecordingsChange = () => {
		loadRecordings();
	};

	if (isLoading) {
		return (
			<div style={{ padding: '2rem' }}>
				<p>Loading...</p>
			</div>
		);
	}

	if (error) {
		return (
			<div style={{ padding: '2rem' }} role="alert">
				<p>Error: {error}</p>
			</div>
		);
	}

	return (
		<div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
			<h1>Audio Recorder and Player</h1>

			<AudioRecorder onSave={handleSaveRecording} />
			<AudioAssembly recordings={recordings} onRecordingsChange={handleRecordingsChange} />
		</div>
	);
}