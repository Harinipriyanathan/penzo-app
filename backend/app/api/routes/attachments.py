from pathlib import Path
import re
import uuid
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse

from app.core.config import settings
from app.core.dependencies import get_current_user
from app.models.user import User

router = APIRouter(prefix="/attachments", tags=["Receipt & Bill Attachments"])

ALLOWED_ENTITY_TYPES = {"salary", "income", "expense", "transaction", "emi", "calendar", "savings"}
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_BYTES = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
_SAFE_NAME_RE = re.compile(r"^[A-Za-z0-9_\-\.]+$")


def _entity_dir(user_id: int, entity_type: str, entity_id: int) -> Path:
    if entity_type not in ALLOWED_ENTITY_TYPES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported entity type.")
    base = Path(settings.UPLOAD_DIR).resolve()
    target = (base / str(user_id) / entity_type / str(entity_id)).resolve()
    if base not in target.parents:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid upload path.")
    return target


def _file_url(entity_type: str, entity_id: int, filename: str) -> str:
    return f"{settings.API_PREFIX}/attachments/file/{entity_type}/{entity_id}/{filename}"


@router.get("/{entity_type}/{entity_id}")
def list_attachments(
    entity_type: str,
    entity_id: int,
    current_user: User = Depends(get_current_user),
):
    folder = _entity_dir(current_user.id, entity_type, entity_id)
    if not folder.exists():
        return {"items": []}

    items: List[dict] = []
    for path in sorted(folder.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True):
        if path.is_file() and path.suffix.lower() in ALLOWED_EXTENSIONS:
            items.append(
                {
                    "filename": path.name,
                    "size": path.stat().st_size,
                    "url": _file_url(entity_type, entity_id, path.name),
                    "uploaded_at": path.stat().st_mtime,
                }
            )
    return {"items": items}


@router.post("/{entity_type}/{entity_id}", status_code=status.HTTP_201_CREATED)
async def upload_attachment(
    entity_type: str,
    entity_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    folder = _entity_dir(current_user.id, entity_type, entity_id)
    orig_name = file.filename or "receipt.jpg"
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only JPG, PNG, and WebP images are allowed.",
        )

    content = await file.read()
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(content) > MAX_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Image must be smaller than {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    folder.mkdir(parents=True, exist_ok=True)
    safe_filename = f"bill_{uuid.uuid4().hex[:12]}{ext}"
    dest = folder / safe_filename
    dest.write_bytes(content)

    return {
        "filename": safe_filename,
        "size": len(content),
        "url": _file_url(entity_type, entity_id, safe_filename),
    }


@router.get("/file/{entity_type}/{entity_id}/{filename}")
def get_attachment_file(
    entity_type: str,
    entity_id: int,
    filename: str,
    current_user: User = Depends(get_current_user),
):
    if not _SAFE_NAME_RE.match(filename):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid filename.")
    folder = _entity_dir(current_user.id, entity_type, entity_id)
    file_path = (folder / filename).resolve()
    if folder not in file_path.parents or not file_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found.")
    return FileResponse(file_path)


@router.delete("/{entity_type}/{entity_id}/{filename}")
def delete_attachment(
    entity_type: str,
    entity_id: int,
    filename: str,
    current_user: User = Depends(get_current_user),
):
    if not _SAFE_NAME_RE.match(filename):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid filename.")
    folder = _entity_dir(current_user.id, entity_type, entity_id)
    file_path = (folder / filename).resolve()
    if folder not in file_path.parents or not file_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found.")
    file_path.unlink()
    return {"message": "Attachment deleted."}
