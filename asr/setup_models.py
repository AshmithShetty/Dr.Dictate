from pathlib import Path

from faster_whisper.utils import download_model

MODEL_DIR = Path(__file__).resolve().parent / 'models' / 'whisper-small'


def main():
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    if (MODEL_DIR / 'model.bin').is_file():
        return
    print('Downloading multilingual Whisper small for local transcription', flush=True)
    download_model('small', output_dir=str(MODEL_DIR))


if __name__ == '__main__':
    main()
