from typing import List, Optional

from pydantic import BaseModel, Field


class ConversationMessage(BaseModel):
    role: str  # "user" | "agent"
    content: str


class DiaryEntry(BaseModel):
    id: str
    date: str
    rawText: str
    conversation: List[ConversationMessage] = Field(default_factory=list)
    summary: str = ""
    nextActions: List[str] = Field(default_factory=list)
    createdAt: str
    updatedAt: str


class StartRequest(BaseModel):
    rawText: str
    date: Optional[str] = None


class ChatRequest(BaseModel):
    message: str
    date: Optional[str] = None


class SummarizeRequest(BaseModel):
    date: Optional[str] = None


class AppendRequest(BaseModel):
    text: str
    date: Optional[str] = None
