"""Optional server-to-server portal guide. Never forward JWTs or patient records."""
import os
import secrets

from fastapi import FastAPI, Header, HTTPException
import httpx
from pydantic import BaseModel, Field

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


class Query(BaseModel):
    message: str = Field(min_length=1, max_length=500)


@app.post("/chat")
async def chat(query: Query, authorization: str = Header(default="")):
    secret = os.getenv("ASSISTANT_SECRET")
    if not secret or not secrets.compare_digest(authorization, f"Bearer {secret}"):
        raise HTTPException(401)
    key = os.getenv("OPENAI_API_KEY")
    if not key:
        raise HTTPException(503)
    prompt = (
        "You are the CareBridge portal guide. Only answer questions about using the portal. "
        "Give no medical advice. Never request personal details. You cannot change appointments. "
        "Find a doctor > Book visit lets a patient request a slot in India time. "
        "Appointments shows visit status, meeting links and cancellation. Doctors confirm or reschedule. "
        "Prescriptions supports printing. Reports allows PDF, PNG and JPEG sharing with confirmed doctors. "
        "Messages is for confirmed visits. Give brief instructions in plain language."
    )
    async with httpx.AsyncClient(timeout=10) as client:
        r = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {key}"},
            json={"model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
                  "messages": [{"role": "system", "content": prompt},
                               {"role": "user", "content": query.message}]},
        )
        if r.is_error:
            raise HTTPException(502)
        return {"answer": r.json()["choices"][0]["message"]["content"]}
