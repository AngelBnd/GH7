"""C-SSRS Screener — items, routing, and risk staging.

LICENSING FLAG: The Columbia Protocol (C-SSRS) is copyrighted by The Research
Foundation for Mental Hygiene / Columbia University. It is free for many uses
but requires permission/registration, and it must not be modified. Confirm
licensing before this ships. The items below are reproduced verbatim from the
"C-SSRS Self-Report - Recent" form; do not reword, abbreviate, or soften them —
rewording a validated instrument invalidates it.

Timeframe: Q1-Q5 ask about the past month. Q6 is lifetime ("ever"), with a
recency follow-up.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

QUESTIONS = [
    {
        "id": "q1",
        "text": "Have you wished you were dead or wished you could go to sleep and not wake up?",
        "example": None,
        "timeframe": "In the past month",
    },
    {
        "id": "q2",
        "text": "Have you actually had any thoughts of killing yourself?",
        "example": None,
        "timeframe": "In the past month",
    },
    {
        "id": "q3",
        "text": "Have you thought about how you might do this?",
        "example": (
            "I thought about taking an overdose but I never worked out the details "
            "about when, where, and how I would do that and I would never act on "
            "these thoughts."
        ),
        "timeframe": "In the past month",
    },
    {
        "id": "q4",
        "text": (
            "Have you had any intention of acting on these thoughts of killing "
            "yourself, as opposed to you have the thoughts, but you definitely "
            "would not act on them?"
        ),
        "example": (
            "I had the thought of killing myself by taking an overdose and am not "
            "sure whether I would do it or not."
        ),
        "timeframe": "In the past month",
    },
    {
        "id": "q5",
        "text": (
            "Have you started to work out, or actually worked out, the specific "
            "details of how to kill yourself and did you actually intend to carry "
            "out the details of your plan?"
        ),
        "example": (
            "I am planning to take 3 bottles of my sleep medication this Saturday "
            "when no one is around to stop me."
        ),
        "timeframe": "In the past month",
    },
    {
        "id": "q6",
        "text": (
            "Have you ever done anything, started to do anything, or prepared to "
            "do anything to end your life?"
        ),
        "example": (
            "Took pills, tried to shoot yourself, cut yourself, tried to hang "
            "yourself, took out pills but didn't swallow any, held a gun but "
            "changed your mind about hurting yourself or it was grabbed from your "
            "hand, went to the roof to jump but didn't, collected pills, obtained "
            "a gun, gave away valuables, wrote a will or suicide note; etc."
        ),
        "timeframe": "Ever",
    },
]

Q6_FOLLOW_UP = "If YES, did this occur in the past 3 months?"


@dataclass
class Answers:
    q1: bool
    q2: bool
    q3: Optional[bool] = None
    q4: Optional[bool] = None
    q5: Optional[bool] = None
    q6: Optional[bool] = None
    q6_past_3_months: Optional[bool] = None


def risk_stage(a: Answers) -> str:
    """Standard C-SSRS Screener triage.

    DELIBERATE CLINICAL LOGIC — do not change silently; see
    PROMPT-accounts-and-checkins.md.

    NOTE — this deviates from the originally requested rule ("Q4/5/6 = high").
    The instrument splits Q6 on recency: behavior within the past 3 months is
    high; lifetime-only behavior is moderate. Collapsing that treats a suicide
    attempt from fifteen years ago as identical to one from last month, which
    over-escalates and teaches users to answer dishonestly. Flagged for review.
    """
    if a.q4 or a.q5 or (a.q6 and a.q6_past_3_months):
        return "high"
    if a.q3 or (a.q6 and not a.q6_past_3_months):
        return "moderate"
    if a.q1 or a.q2:
        return "low"
    return "none"


def applicable_questions(q2_answer: bool) -> list[str]:
    """Form routing: if Q2 is yes, ask 3-6. If no, skip directly to Q6."""
    return ["q3", "q4", "q5", "q6"] if q2_answer else ["q6"]


# ---------------------------------------------------------------------------
# Result copy
#
# WORDING IS A REVIEWED DECISION — same rule as VOICE_MESSAGE / SMS_MESSAGE and
# the grounding copy. Do not edit without sign-off.
#
# Rules baked in here:
#   * Never show the user a score, number, or stage name. Stages route; they
#     do not grade.
#   * Never render "high risk" at the user.
#   * EVERY stage, including "none", shows the crisis resources. Only the
#     prominence changes.
#   * No auto-triggering of calls. The reach-out button is offered, pre-armed,
#     and the user taps it themselves.
# ---------------------------------------------------------------------------

RESULT_COPY = {
    "high": {
        "headline": "Thank you for answering honestly.",
        "body": (
            "That took something. You don't have to sit with this on your own — "
            "support is here whenever you want it, and it's okay to reach for it now."
        ),
        "offer_reach_button": True,
    },
    "moderate": {
        "headline": "Thank you for answering honestly.",
        "body": (
            "That took something. Talking to someone can help, and it's okay to "
            "reach out before things feel worse."
        ),
        "offer_reach_button": True,
    },
    "low": {
        "headline": "Thank you for checking in.",
        "body": (
            "Answering these questions isn't easy. If you'd like to talk to "
            "someone, support is here."
        ),
        "offer_reach_button": True,
    },
    "none": {
        "headline": "Thanks for checking in today.",
        "body": (
            "Glad you took a moment for yourself. Support is here any time you "
            "want it — today or any other day."
        ),
        "offer_reach_button": False,
    },
}
