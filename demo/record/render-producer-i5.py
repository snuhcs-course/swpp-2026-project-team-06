"""Retiming actual screencast frames keeps waits and navigation out of the cut."""

from bisect import bisect_right
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory


def render(raw, shots, output):
    frames = sorted(raw.glob("f*.jpg"))
    times = [frame.stat().st_mtime for frame in frames]
    if not frames:
        raise ValueError("No HQ screencast frames were captured")
    with TemporaryDirectory() as directory:
        count = 0
        for start, stop, seconds in shots:
            for tick in range(seconds * 25):
                timestamp = start + (stop - start) * tick / (seconds * 25)
                index = max(0, bisect_right(times, timestamp) - 1)
                (Path(directory) / f"{count:05}.jpg").symlink_to(frames[index])
                count += 1
        subprocess.run([
            "ffmpeg", "-y", "-loglevel", "error", "-framerate", "25",
            "-i", f"{directory}/%05d.jpg", "-vf", "scale=1280:800:flags=lanczos,format=yuv420p",
            "-an", "-c:v", "libx264", "-crf", "17", "-preset", "fast",
            "-movflags", "+faststart", output,
        ], check=True)


if __name__ == "__main__":
    render(Path(sys.argv[1]).resolve(), json.loads(sys.argv[2]), sys.argv[3])
