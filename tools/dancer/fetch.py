"""Downloads what the dancer is made of to ~/.cache/aura-dancer (about 50 MB).

python3 fetch.py   gets only what is not there yet
"""
import os
import urllib.request
import zipfile
from multiprocessing.pool import ThreadPool

from vrm import VROID

# The page of these: https://opengameart.org/content/vroid-studio-cc0-models
PEOPLE = "https://opengameart.org/sites/default/files"


def get(job):
    url, to = job
    if os.path.exists(to):
        return
    urllib.request.urlretrieve(url, f"{to}.part")
    if url.endswith(".zip"):
        with zipfile.ZipFile(f"{to}.part") as z:
            inside = z.read(next(n for n in z.namelist() if n.endswith(".vrm")))
        with open(f"{to}.part", "wb") as f:
            f.write(inside)
    os.rename(f"{to}.part", to)
    print(os.path.basename(to))


def main():
    os.makedirs(VROID, exist_ok=True)
    jobs = [(f"{PEOPLE}/{n.lower()}.zip", f"{VROID}/{n}.vrm") for n in ("AvatarSample_F", "AvatarSample_G", "HairSample_Female")]
    with ThreadPool(6) as pool:
        pool.map(get, jobs, chunksize=1)


if __name__ == "__main__":
    main()
