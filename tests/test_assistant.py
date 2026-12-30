"""Exercise the optional Python service without making a paid request."""
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

import httpx
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "patient-portal" / "assistant"))
from chatbot import app


class GuideTests(unittest.TestCase):
    def test_service(self):
        client = TestClient(app)
        headers = {"Authorization": "Bearer test-secret"}
        body = {"message": "How do I book a visit?"}
        with patch.dict(os.environ, {"ASSISTANT_SECRET": "test-secret", "OPENAI_API_KEY": ""}, clear=True):
            self.assertEqual(client.post("/chat", json=body).status_code, 401)
            self.assertEqual(client.post("/chat", json=body, headers=headers).status_code, 503)
            self.assertEqual(client.post("/chat", json={"message": ""}, headers=headers).status_code, 422)
            os.environ["OPENAI_API_KEY"] = "test"
            response = httpx.Response(200, json={"choices": [{"message": {"content": "Book visit"}}]})
            with patch.object(httpx.AsyncClient, "post", new=AsyncMock(return_value=response)) as send:
                result = client.post("/chat", json=body, headers=headers)
                self.assertEqual(result.json(), {"answer": "Book visit"})
                self.assertEqual(send.call_args.kwargs["json"]["messages"][-1]["content"], body["message"])


if __name__ == "__main__":
    unittest.main()
