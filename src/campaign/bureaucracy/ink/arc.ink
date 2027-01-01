// 《流域議會的暗流》. Everything in here is invented: the council, its stations, its numbers and its people.
//
// A line ends with who says it:
//   lin, zhou, mist, eos      the crew, over the radio
//   council, audit            the officer and the protocol of the council, on their own channel
//   doc, paper, seal          title, clauses and signature of a paper on the desk
//   note                      a plain line on a page of results
// <name> is put in by the game while it is played: see narrator.ts.

EXTERNAL reading(name)
EXTERNAL order(name, value)

VAR audit_logs_collected = 0
VAR boomerang_triggered = false
VAR overload_compliance = 60
VAR ally_trust = 1
VAR registry_access = false
VAR anvil_stays = false
VAR objections = 0

INCLUDE 1_levy.ink
INCLUDE 2_exemption.ink
INCLUDE 3_boomerang.ink
INCLUDE 4_backbone.ink

-> END

// How many pieces of the chain are in our hands: the list, the recordings, the light.
=== function evidence()
~ temp n = 0
{ registry_access:
  ~ n = n + 1
}
{ audit_logs_collected >= 3:
  ~ n = n + 1
}
{ boomerang_triggered:
  ~ n = n + 1
}
~ return n

// The list alone only names who pays. It takes a reading or the light to show who does not.
=== function chain_holds()
~ return audit_logs_collected >= 3 or boomerang_triggered
