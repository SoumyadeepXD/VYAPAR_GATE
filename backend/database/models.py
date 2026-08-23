import datetime
from typing import Any, Optional
from sqlalchemy import (
    Column,
    String,
    Integer,
    Boolean,
    DateTime,
    JSON,
    Text,
)
from sqlalchemy.orm import declarative_base

Base = declarative_base()


def utc_now():
    return datetime.datetime.now(datetime.timezone.utc)


class Product(Base):
    __tablename__ = "products"

    sku = Column(String(64), primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    price_paise = Column(Integer, nullable=False)  # Integer Paise only
    currency = Column(String(8), default="INR", nullable=False)
    stock = Column(Integer, default=0, nullable=False)
    max_qty_per_order = Column(Integer, default=5, nullable=False)
    policies = Column(JSON, nullable=True)


class CheckoutIntent(Base):
    __tablename__ = "checkout_intents"

    id = Column(Integer, primary_key=True, autoincrement=True)
    intent_id = Column(String(128), unique=True, index=True, nullable=False)
    session_id = Column(String(128), index=True, nullable=False)
    buyer_agent_id = Column(String(64), default="buyer_agent", nullable=False)
    budget_paise = Column(Integer, nullable=False)
    status = Column(String(32), default="PENDING", nullable=False)  # PENDING, APPROVED, REJECTED, EXECUTED
    payload = Column(JSON, nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)


class Order(Base):
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True, autoincrement=True)
    intent_id = Column(String(128), index=True, nullable=False)
    session_id = Column(String(128), index=True, nullable=False)
    buyer_agent_id = Column(String(64), default="buyer_agent", nullable=False)
    razorpay_order_id = Column(String(128), nullable=True)
    amount_paise = Column(Integer, nullable=False)  # Integer Paise only
    currency = Column(String(8), default="INR", nullable=False)
    receipt = Column(String(128), index=True, nullable=False)
    status = Column(String(32), default="PENDING", nullable=False)  # PENDING, CREATED, HELD, FAILED, COMPLETED
    created_at = Column(DateTime, default=utc_now, nullable=False)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String(128), primary_key=True, index=True)
    decision_id = Column(String(128), nullable=True, index=True)
    session_id = Column(String(128), index=True, nullable=False)
    agent = Column(String(64), nullable=False)
    action = Column(String(64), nullable=False)
    status = Column(String(32), nullable=False)  # APPROVED, REJECTED, HELD, SUCCESS, FAILED, REQUESTED
    result = Column(String(64), nullable=True)
    reason = Column(Text, nullable=True)
    amount_paise = Column(Integer, default=0, nullable=False)
    metadata_json = Column(JSON, nullable=True)
    timestamp = Column(DateTime, default=utc_now, nullable=False, index=True)


class DemoState(Base):
    __tablename__ = "demo_state"

    id = Column(Integer, primary_key=True, default=1)
    failure_mode = Column(Boolean, default=False, nullable=False)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now, nullable=False)
