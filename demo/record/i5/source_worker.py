# I5 demo (DEV-398): local source-analysis worker with a fixed text extraction (no provider call).
# Photo finding, OCR privacy pass, page building and checks are the real code paths.
import sys
from app.source_analysis import worker
from app.ai.source_analysis import ExtractionResponse
from app.source_analysis.schemas import Extraction
RULES = [("3대째", "farmStory"), ("껍질이 얇고", "taste"), ("당도", "qualityEvidence"), ("5kg", "composition"),
         ("서늘하고", "storage"), ("그날 아침", "productionProcess"), ("수확 노트", "name")]
def reply(mode, model, chunk, targets, images, **kwargs):
    rows = []
    for page in chunk["pages"]:
        for span in page["spans"]:
            t = span["text"]
            for key, field in RULES:
                if key in t:
                    value = "하우스 감귤" if field == "name" else t
                    rows.append(dict(targetId=targets[0]["id"], fieldKey=field, value=value, historical=False,
                        evidence=[dict(sourceId=chunk["sourceId"], sourceRevision=chunk["sourceRevision"], page=page["number"], spanIds=[span["id"]], quote=t)]))
                    break
    print("extract spans", sum(len(p["spans"]) for p in chunk["pages"]), "rows", len(rows), file=sys.stderr)
    return ExtractionResponse(Extraction(candidates=rows, photo_requests=[]), {"mock": True}, None)
worker.extract = reply
n = 0
for _ in range(200):
    if not worker.run_once(): break
    n += 1
print("worker steps", n, file=sys.stderr)
