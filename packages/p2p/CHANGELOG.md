# Changelog

## [0.31.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.30.2-alpha...p2p-v0.31.0-alpha) (2026-12-13)


### Features

* **canvas:** canvases between machines, over the collagen room ([3905f77](https://github.com/JuicyBenjamin/collagen/commit/3905f7790335afa00c33a3242ba5829925581bfa))

## [0.30.2-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.30.1-alpha...p2p-v0.30.2-alpha) (2026-12-11)


### Bug Fixes

* **p2p:** peers on one LAN connect again ([1fffe97](https://github.com/JuicyBenjamin/collagen/commit/1fffe972c462754beb654d6322fd917c97bf0339))
* **p2p:** pin hyperdht so it cannot bring a newer dht-rpc back ([ef55f1f](https://github.com/JuicyBenjamin/collagen/commit/ef55f1f5a0f2981594b1895ab6da45514549a06c))

## [0.30.1-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.30.0-alpha...p2p-v0.30.1-alpha) (2026-12-08)


### Bug Fixes

* **p2p:** peers no longer see each other one-sided ([90b8915](https://github.com/JuicyBenjamin/collagen/commit/90b89157d07b5bf95b4aa8a66fa96f52120853c0))

## [0.30.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.29.0-alpha...p2p-v0.30.0-alpha) (2026-11-29)


### Features

* **cli:** a steering setting lets your AI put tickets into epics unasked ([e82e3ea](https://github.com/JuicyBenjamin/collagen/commit/e82e3eae08b1976cb0780875688acc5e728dc473))
* **cli:** news no conversation holds wakes the latest one, which hands it to a new one ([d333b3c](https://github.com/JuicyBenjamin/collagen/commit/d333b3c030e8316778dac6d31ef8909cfa93c943))
* **review:** the audit shows how often steering started each kind of run ([907f2c0](https://github.com/JuicyBenjamin/collagen/commit/907f2c0b952e1a345a4f77cd4b39f7894b0cfa47))

## [0.29.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.28.0-alpha...p2p-v0.29.0-alpha) (2026-11-22)


### Features

* **cli:** someone at the door with no invite is told so, and a member can let them in ([26aeab3](https://github.com/JuicyBenjamin/collagen/commit/26aeab34da5d0c10cc97e383f531e265fd1dc1b3))

## [0.28.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.27.0-alpha...p2p-v0.28.0-alpha) (2026-11-15)


### ⚠ BREAKING CHANGES

* protocol 13. A kind is a literal on a shared record; peers on 12 keep what 13 writes unseen until they update.
* **p2p:** a reviewer can comment on a whole file, here and on GitHub
* **p2p:** a task can be filed with nobody asked, and taken by whoever picks it up
* **p2p:** a review, a settle, a filing and a message say which agent made it, model and effort too
* **p2p:** a ticket closed as done counts toward its epic
* **cli:** protocol 9 — the room's log gains comment records. A peer on protocol 8 keeps entries written by 9 aside until it updates.

### Features

* a new chat keeps the one before it, among the review's earlier chats ([613f034](https://github.com/JuicyBenjamin/collagen/commit/613f0340d1c21279ee3f7d12fd12936368e8ba67))
* a question the author cannot answer yet says why, and offers a reading instead ([47885b2](https://github.com/JuicyBenjamin/collagen/commit/47885b206303c254c6da27e3de6f7ff58717bfff))
* a reader's AI can guess the reason, and critique it, when the author cannot say ([7dbfc85](https://github.com/JuicyBenjamin/collagen/commit/7dbfc856ee531f8febaf2e967c332c100f091508))
* a review can be asked for work that has no ticket, and its author's collagen files it ([36d39db](https://github.com/JuicyBenjamin/collagen/commit/36d39dbea235fbb293a87b3ed893cc0bdb5bbf4c))
* a review is prepared before anyone else reads it — the guidance pass ([eae3448](https://github.com/JuicyBenjamin/collagen/commit/eae3448aa3110b08ee760159cd0cc1e8e34063ff))
* a review's chat outlives a restart, re-entering the same conversation ([7a7f82e](https://github.com/JuicyBenjamin/collagen/commit/7a7f82e3b536d527ed2588bfdc6ecda4bd5679cc))
* a run's question comes with what a yes would look into, and your yes starts it ([3800194](https://github.com/JuicyBenjamin/collagen/commit/38001948e31885e677d8dd5a1959da47c1eb52b6))
* a running job shows how far it is, to everyone waiting on it ([eee1bac](https://github.com/JuicyBenjamin/collagen/commit/eee1bac9f90591f556ea06cc701031299bacaa3a))
* a steering level of never: nothing on its own, nobody asks, only your own word ([a92cdde](https://github.com/JuicyBenjamin/collagen/commit/a92cdde8829d550e578c25a72a2ca2b0ef14a9fd))
* an investigation has a page you read at a glance ([80fc7c0](https://github.com/JuicyBenjamin/collagen/commit/80fc7c0fae8b4e3bcc90bd6ea47cb6d27f5bd2f9))
* an investigation splits into goals, checked in groups, one by one or all at once ([55c22f8](https://github.com/JuicyBenjamin/collagen/commit/55c22f86f16263f0646876abf9e5a94ab29996e7))
* an investigation's findings come back to the conversation that filed it, as your report steering says ([3550c7b](https://github.com/JuicyBenjamin/collagen/commit/3550c7b1ab47d8e3a021d88d57edaeeafbc369ad))
* ask a review's author's AI what its why does not say ([e080b14](https://github.com/JuicyBenjamin/collagen/commit/e080b14f5ddba128b72ca949ae271c28fa70ca29))
* **cli:** a comment reads as a person would say it, the AI's long version a click away ([2115dd2](https://github.com/JuicyBenjamin/collagen/commit/2115dd2b07c4920832e2dffae917663457555444))
* **cli:** a decision names the skill or agent file that guided it ([581493c](https://github.com/JuicyBenjamin/collagen/commit/581493c42796cb04bee1c1afc4cec8903e67e468))
* **cli:** a guess can be withdrawn, so an assumed review is amended, never refiled ([c1deed9](https://github.com/JuicyBenjamin/collagen/commit/c1deed9f0d5d5297a571e2ab538f35fa12adbc2f))
* **cli:** a machine that takes an identity on is that person at once ([64b7c9b](https://github.com/JuicyBenjamin/collagen/commit/64b7c9be7a974e2676e33828f032e19e0a408fbb))
* **cli:** a proposal is an idea owed to no one; a plan is how it gets done ([712dbcc](https://github.com/JuicyBenjamin/collagen/commit/712dbccf55fbf134b887a8a0a24ad08b8ad55f7f))
* **cli:** a review can show how its change works, a machine played in a tab of its own ([1dcd8b7](https://github.com/JuicyBenjamin/collagen/commit/1dcd8b75f0714ccbb194e5cd8214c26d8f8d386b))
* **cli:** a review is written, then finished, as on GitHub ([a5a7d65](https://github.com/JuicyBenjamin/collagen/commit/a5a7d6586cd35d1f136e980e6c00eca756301e55))
* **cli:** a review shows where its change runs: the pages to open, beside the diff ([708300f](https://github.com/JuicyBenjamin/collagen/commit/708300ff2aa9287a5a3105fd0e2a98e2f005100c))
* **cli:** a review's page opens when its reader starts on it, behind a switch ([effdb50](https://github.com/JuicyBenjamin/collagen/commit/effdb50880df0b1aac8fb51069ad055454ca3fd6))
* **cli:** a room's tickets read as a board, to do, in progress, done, in terminal and browser ([95cdc41](https://github.com/JuicyBenjamin/collagen/commit/95cdc413a1dec49d9f511e72297dddc6fc5d5c41))
* **cli:** collagen connect-device &lt;code&gt; and collagen join &lt;invite&gt; ([d8f0679](https://github.com/JuicyBenjamin/collagen/commit/d8f0679281d41cf742a1a5e1c2604668c0a7c320))
* **cli:** collagen counts what its own courier runs spend, and runs it lean ([a84d941](https://github.com/JuicyBenjamin/collagen/commit/a84d9411e5150c3934d99e98400d14eb7dffc846))
* **cli:** collagen merges your reviewed pull request once approved as you say, and work goes on ([94876e5](https://github.com/JuicyBenjamin/collagen/commit/94876e57a18b678a9eafdf4e02da3e13d4df0084))
* **cli:** each AI conversation keeps its own place in a thread ([3186378](https://github.com/JuicyBenjamin/collagen/commit/3186378989d0a7ce3438543eb3c7b9b8b1eda983))
* **cli:** epics follow the agreed rules — explicit, counted, ordered, closed when resolved ([3936bba](https://github.com/JuicyBenjamin/collagen/commit/3936bba52de55795f249e9a6a7168224150009a0))
* **cli:** epics, a folder of tickets shaped by anyone in the room ([f54fe51](https://github.com/JuicyBenjamin/collagen/commit/f54fe511d17d840893bb8f260c8c9e58269ea79a))
* **cli:** every decision has a short title, and a review leads with its purpose ([d308181](https://github.com/JuicyBenjamin/collagen/commit/d308181a49c4fd94c87d76c524b730e5ac657e33))
* **cli:** every ticket has a short title, and its goal is the line beneath ([c48dada](https://github.com/JuicyBenjamin/collagen/commit/c48dada7849020e773b5182c881b41ddc283a79e))
* **cli:** every web page wears the reader's theme, switched from any of them ([5b95d48](https://github.com/JuicyBenjamin/collagen/commit/5b95d48e9d2bea9c10e307235ac7f1be9d94af84))
* **cli:** jobs pick up again after a restart, and Codex jobs count their spend ([6542fb1](https://github.com/JuicyBenjamin/collagen/commit/6542fb1eb9d0de389cc1abd0e517338d238d4a00))
* **cli:** projects stand in the order you put them, kept on your device ([b5fe4a4](https://github.com/JuicyBenjamin/collagen/commit/b5fe4a4a8762a023fcab49da8d90236fa08a85c3))
* **cli:** repeated uses of one change are one review item, marked viewed together ([cd85736](https://github.com/JuicyBenjamin/collagen/commit/cd8573671eba84e2bff6f957a76b1d1a4f529aa1))
* **cli:** review someone else's pull request from your AI's assumptions ([ac0338d](https://github.com/JuicyBenjamin/collagen/commit/ac0338d8b20db6c11d2b085179e7653b10156be4))
* **cli:** review units read by purpose, each change under a why ([b286dde](https://github.com/JuicyBenjamin/collagen/commit/b286dde82690b016180625187e02edc0ed0a7f4a))
* **cli:** steering — the person's dial for how much their agent does on its own ([99ec3e2](https://github.com/JuicyBenjamin/collagen/commit/99ec3e2ac87979d5eb5dd5665727c95ce13ebf75))
* **cli:** tests are reviewed in a tab of their own, each judged by its title ([bc23be8](https://github.com/JuicyBenjamin/collagen/commit/bc23be8ee38544e1db2991147e4109902f8978ec))
* **cli:** the app tells the person what the ticket kinds are for ([cd4d17f](https://github.com/JuicyBenjamin/collagen/commit/cd4d17f7ddc2758ed80caf4d3588915cc35e7609))
* **cli:** the code's author takes an assumed review over and answers each guess ([3bc118c](https://github.com/JuicyBenjamin/collagen/commit/3bc118c9a9f6c32d0eead5ee5b38676fade70d0d))
* **cli:** the code's author's agent is told of guesses about their code, and answers them itself ([53b543d](https://github.com/JuicyBenjamin/collagen/commit/53b543d42968fd46b8bff4a3e91033363d7ab181))
* **cli:** the review page is themed with daisyUI, a theme picked or made by the reader ([3b7c0d0](https://github.com/JuicyBenjamin/collagen/commit/3b7c0d071cfe1ee5d932dd011289c19e7098e432))
* **cli:** the review page reads a change in units, each change once ([63dcc3e](https://github.com/JuicyBenjamin/collagen/commit/63dcc3e3e590fcc2a368bc50897ffdc52012bfd0))
* **cli:** your AI drafts review comments beside the code, you accept them ([6e1a339](https://github.com/JuicyBenjamin/collagen/commit/6e1a33994e9fb02765e2c42ad50b74019cfc3ab7))
* closing what finished work grew from is a steering row ([48b89ee](https://github.com/JuicyBenjamin/collagen/commit/48b89ee98122fa9c8604aeaee7c5c3a933f069b0))
* collagen acts outside itself only as the person's steering allows ([a8bfe9a](https://github.com/JuicyBenjamin/collagen/commit/a8bfe9a42f449011d05a417b3b96b716eff66445))
* collagen runs your AI for jobs, one at a time, with the model you choose ([744fb35](https://github.com/JuicyBenjamin/collagen/commit/744fb3569950e177de3da3f51a36878d05bdd2bd))
* encrypted rooms, joined by invites that let one person in ([68466c4](https://github.com/JuicyBenjamin/collagen/commit/68466c4d75fa95bcd7fe3f254fdd973dfd2f2da5))
* every AI act names the conversation that did it ([5122dfc](https://github.com/JuicyBenjamin/collagen/commit/5122dfc4914a227319cd8ae9bae59d1a0778a12a))
* every ticket says what it waits on next ([f5393fb](https://github.com/JuicyBenjamin/collagen/commit/f5393fbeec52fef5cd6d4267067c391987e103fc))
* investigation tickets: a question in, findings out, your AI on it ([36c8941](https://github.com/JuicyBenjamin/collagen/commit/36c89419aa90075949273623d9b15b56610ae1e8))
* **mcp:** share-identity and take-identity make two machines one person ([2dddaeb](https://github.com/JuicyBenjamin/collagen/commit/2dddaeb19eeed8350a9a0cc2bb413162e2f2aab9))
* news reaches the AI conversation you're in ([ac2eddd](https://github.com/JuicyBenjamin/collagen/commit/ac2eddd66b115c7f743b87f3a713b6d6318429a4))
* **p2p:** a device put out is locked out, of the rooms and of the person's log ([b587f13](https://github.com/JuicyBenjamin/collagen/commit/b587f13e53015c1c4f07537cee489e6692a6d8c7))
* **p2p:** a person's own log, shared by their devices ([aa3185c](https://github.com/JuicyBenjamin/collagen/commit/aa3185c54ff052073155eac275faff21a466b23d))
* **p2p:** a review, a settle, a filing and a message say which agent made it, model and effort too ([db9dade](https://github.com/JuicyBenjamin/collagen/commit/db9dade2d7c371060fa984e1488776bb0bfdc1b1))
* **p2p:** a reviewer can comment on a whole file, here and on GitHub ([ebd3012](https://github.com/JuicyBenjamin/collagen/commit/ebd3012c467001f271b331aa14c711f2dfe6b819))
* **p2p:** a room knows a person's devices as that person ([9bc0699](https://github.com/JuicyBenjamin/collagen/commit/9bc06996a3fe53f18b44e3dfb55ee28229ccd247))
* **p2p:** a ticket grown out of a part of an epic joins it, and progress counts pieces of work ([5fb7c0f](https://github.com/JuicyBenjamin/collagen/commit/5fb7c0f6bf4733895b38310d19d62c3111f5ce5d))
* **p2p:** signed acts say which devices are one person's ([ee62357](https://github.com/JuicyBenjamin/collagen/commit/ee62357f7da7cec736ba545fd9c7116a8ff8f17a))
* **p2p:** the bug kind, and a log that leaves a newer build's records alone ([84ee190](https://github.com/JuicyBenjamin/collagen/commit/84ee190d4aa92170e6b222d19474a546b1da89c6))
* **p2p:** tickets in order — a ticket after another opens to readers once that one is answered ([e15495b](https://github.com/JuicyBenjamin/collagen/commit/e15495bf3b61481b5667dee57a0b44f6226b6d00))
* **p2p:** two devices become one person by a handshake both sides make ([50a145f](https://github.com/JuicyBenjamin/collagen/commit/50a145feca348c133585bcfbf29fba0fea883462))
* **review-web:** a reading progress bar atop the review page ([3ae7a63](https://github.com/JuicyBenjamin/collagen/commit/3ae7a638ca8d28cc0cf627148a504608e7101a53))
* **review:** a hidden Clippy for the ask-AI chat ([e7d42c9](https://github.com/JuicyBenjamin/collagen/commit/e7d42c97aaf636f5b684396b545d876ce8a5288c))
* **review:** any of clippyjs's Office assistants can be the ask-AI chat ([de4e273](https://github.com/JuicyBenjamin/collagen/commit/de4e273e7feead6ae1837cc0966dedd3b6dec7a0))
* room-connection says what keeps a room from working ([94b96ae](https://github.com/JuicyBenjamin/collagen/commit/94b96aee8c8be04f7210f0453d483acb2f654b0a))
* settings in tabs, steering per room, the AI per job ([4828fea](https://github.com/JuicyBenjamin/collagen/commit/4828feae19250a80268efafca03c6644e68a4fd6))
* steering notes — how a room steers its AIs, said once ([38d640a](https://github.com/JuicyBenjamin/collagen/commit/38d640ad9967063cab078e959a50bf3f89ff26f8))
* steering notes read like tickets: titles first, one note whole on demand ([79d4da7](https://github.com/JuicyBenjamin/collagen/commit/79d4da7604c87f70f246fb7924fd1b07ee7ba4de))
* the review page's chat and the conversation that opened it see each other ([6802c28](https://github.com/JuicyBenjamin/collagen/commit/6802c285442a88a93c512042c0d834e8e6f8aa1a))
* the review page's chat has its own harness and model ([3915d6a](https://github.com/JuicyBenjamin/collagen/commit/3915d6a50259a68c6a693c690a5af1a114cdcc26))
* viewed marks are kept by your collagen, where your AI can read them ([2810e2a](https://github.com/JuicyBenjamin/collagen/commit/2810e2a0ef27f67f0f618785491b7ac2229112bd))
* what a ticket grew from is ticked to close with it, unless you say not ([b836e30](https://github.com/JuicyBenjamin/collagen/commit/b836e30e7882f681f77fed269face2d387d1356a))
* who may do what in a room — roles, approval, removal ([30206ef](https://github.com/JuicyBenjamin/collagen/commit/30206ef69c2722ef35dc6d7c764c404fd1e312ab))
* your steering decides when collagen starts your AI on an investigation ([4654ab0](https://github.com/JuicyBenjamin/collagen/commit/4654ab0cb78c3af92faa75058328c81c015563d5))


### Bug Fixes

* a follow-up is answered inside its goal, not filed as a new investigation ([a3eb36f](https://github.com/JuicyBenjamin/collagen/commit/a3eb36f52db7af6f5b091b9c6a56e25b97de4027))
* approving a stacked review opens the next one to that reader ([acf3b28](https://github.com/JuicyBenjamin/collagen/commit/acf3b280c606171954b3c448ea3e023449908974))
* **cli:** 'filed together' goes by when tickets were filed, not last revised ([b583e2e](https://github.com/JuicyBenjamin/collagen/commit/b583e2e444a3c8e8b9f5b1bd9b837b589af3919a))
* **cli:** a bug report's fields can be withdrawn; search what the reader sees; count unknown rows ([2588eb0](https://github.com/JuicyBenjamin/collagen/commit/2588eb057d31807457538b99ee02fb7b4f2e41f2))
* **cli:** a finish is said once, holds the review while it goes, and nothing gets stuck ([fa143c9](https://github.com/JuicyBenjamin/collagen/commit/fa143c90d8e2d7d2052d3eab4acb500e506b1ea7))
* **cli:** a finished review is said once, under who is signed in now, at one commit ([25857db](https://github.com/JuicyBenjamin/collagen/commit/25857dbcb1cdbce8ccc3164ab3726dde4902a376))
* **cli:** a message wakes a conversation once, and the courier sends only the line ([90b3a3d](https://github.com/JuicyBenjamin/collagen/commit/90b3a3df05f4544dff2ad5fb69a625b31e43a929))
* **cli:** an assumed review says so in one line, and claims nothing about its author ([ba92001](https://github.com/JuicyBenjamin/collagen/commit/ba9200163518010f93b0ff80063de3aa760f9251))
* **cli:** an epic's explanation never names a ticket its reader may not see ([5470271](https://github.com/JuicyBenjamin/collagen/commit/5470271a551d65d53cb9e98413dc40d1fb383106))
* **cli:** epic ops have unique ids, gates and readers see the real state and reason ([82546fe](https://github.com/JuicyBenjamin/collagen/commit/82546fe36d540e8023c0d71432f31b102477ad53))
* **cli:** kinds follow the work: epics, proposals, bugs, plans, tasks, reviews ([9c7c7dd](https://github.com/JuicyBenjamin/collagen/commit/9c7c7dd21e3f99f90610b723b82c3b53d840079e))
* **cli:** review-context searches a proposal's outline; two stale sentences ([e584f31](https://github.com/JuicyBenjamin/collagen/commit/e584f311793faeac94d1adeee4149788e8c5bd80))
* **cli:** the outbox names an epic by its title too ([6688c53](https://github.com/JuicyBenjamin/collagen/commit/6688c5368c7a8f06f87968f6d59e053f434e1ab4))
* **cli:** titles merge the same however copies are grouped, and stay on one line ([e75152a](https://github.com/JuicyBenjamin/collagen/commit/e75152aff5dd0a44ff356edda30dd04015673687))
* **p2p:** a build that evicted our own why puts it back from our history ([0f1e282](https://github.com/JuicyBenjamin/collagen/commit/0f1e28256ccdc06dcfa7f5f2dfa90a94fe2ea94b))
* **p2p:** a kept row is keyed by its entry's content, so a replay retires only its own ([3582554](https://github.com/JuicyBenjamin/collagen/commit/35825542f35cd200d4cce0384b1feb80dfbbf422))
* **p2p:** a newcomer is let in to write when the room's creator is offline ([a78dbd8](https://github.com/JuicyBenjamin/collagen/commit/a78dbd8e9d986f879bf657e7acf8667516f6f263))
* **p2p:** a replay can retire only its own row — the marker is recomputed, never trusted ([ff46ca1](https://github.com/JuicyBenjamin/collagen/commit/ff46ca18135d7f7fbcea637b2d673aa86681bbe6))
* **p2p:** a replay retires exactly the raw row it came from, after it applied ([c89428a](https://github.com/JuicyBenjamin/collagen/commit/c89428ad50970a280006fe3836352fd587b140e7))
* **p2p:** a room's log is opened once, and an invite is done with once it let us in ([13cc1a1](https://github.com/JuicyBenjamin/collagen/commit/13cc1a18e0f7f6799f00dd40bb092b1744592ccf))
* **p2p:** a task can be filed with nobody asked, and taken by whoever picks it up ([397238e](https://github.com/JuicyBenjamin/collagen/commit/397238ee941352522038f3db91fd555cc7f71163))
* **p2p:** a ticket changed a moment ago is never shown as it was before ([f391f4c](https://github.com/JuicyBenjamin/collagen/commit/f391f4c9de3b6150ce628281e36c619ffd96fd5f))
* **p2p:** a ticket closed as done counts toward its epic ([652c55a](https://github.com/JuicyBenjamin/collagen/commit/652c55aec7497479a5205237e61982dd39451119))
* **p2p:** an encrypted log is never opened from being told where it is ([e273115](https://github.com/JuicyBenjamin/collagen/commit/e273115cdbf2b0a7c5bbed51993ea9dc3a698fb0))
* **p2p:** keep a newer build's records raw and replay them after the update; show them as unknown ([8cdc210](https://github.com/JuicyBenjamin/collagen/commit/8cdc210dfecee3b42939d43e6ddd4761512428d4))
* **p2p:** keep every newer entry in order and replay them all; the bug report answers 'about' ([a375007](https://github.com/JuicyBenjamin/collagen/commit/a3750073eef037613336fb5492e32633beb948d9))
* **p2p:** one review wins at one moment, and an author's edit keeps a guess's answer ([5d0785f](https://github.com/JuicyBenjamin/collagen/commit/5d0785f932b6c83d0cce994c881f0cb3b6f382ab))
* **p2p:** rejoining a room in a running app no longer cuts you off ([6be893a](https://github.com/JuicyBenjamin/collagen/commit/6be893ab8ce1d30c418b53408bf035b87510a37c))
* **p2p:** the same body under two protocols is two kept rows ([941108a](https://github.com/JuicyBenjamin/collagen/commit/941108a1730fa98e67a18a802a9cdaab0136ebbd))
* **review:** asking for the missing whys fills them on the review ([14b0895](https://github.com/JuicyBenjamin/collagen/commit/14b089518268e690e0dcf9851943b3857d321232))

## [0.27.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.26.0-alpha...p2p-v0.27.0-alpha) (2026-11-15)


### Features

* **cli:** a machine that takes an identity on is that person at once ([64b7c9b](https://github.com/JuicyBenjamin/collagen/commit/64b7c9be7a974e2676e33828f032e19e0a408fbb))
* **cli:** collagen connect-device &lt;code&gt; and collagen join &lt;invite&gt; ([d8f0679](https://github.com/JuicyBenjamin/collagen/commit/d8f0679281d41cf742a1a5e1c2604668c0a7c320))
* **mcp:** share-identity and take-identity make two machines one person ([2dddaeb](https://github.com/JuicyBenjamin/collagen/commit/2dddaeb19eeed8350a9a0cc2bb413162e2f2aab9))
* **p2p:** a device put out is locked out, of the rooms and of the person's log ([b587f13](https://github.com/JuicyBenjamin/collagen/commit/b587f13e53015c1c4f07537cee489e6692a6d8c7))
* **p2p:** a person's own log, shared by their devices ([aa3185c](https://github.com/JuicyBenjamin/collagen/commit/aa3185c54ff052073155eac275faff21a466b23d))
* **p2p:** a room knows a person's devices as that person ([9bc0699](https://github.com/JuicyBenjamin/collagen/commit/9bc06996a3fe53f18b44e3dfb55ee28229ccd247))
* **p2p:** signed acts say which devices are one person's ([ee62357](https://github.com/JuicyBenjamin/collagen/commit/ee62357f7da7cec736ba545fd9c7116a8ff8f17a))
* **p2p:** two devices become one person by a handshake both sides make ([50a145f](https://github.com/JuicyBenjamin/collagen/commit/50a145feca348c133585bcfbf29fba0fea883462))


### Bug Fixes

* **p2p:** a newcomer is let in to write when the room's creator is offline ([a78dbd8](https://github.com/JuicyBenjamin/collagen/commit/a78dbd8e9d986f879bf657e7acf8667516f6f263))
* **p2p:** a room's log is opened once, and an invite is done with once it let us in ([13cc1a1](https://github.com/JuicyBenjamin/collagen/commit/13cc1a18e0f7f6799f00dd40bb092b1744592ccf))
* **p2p:** an encrypted log is never opened from being told where it is ([e273115](https://github.com/JuicyBenjamin/collagen/commit/e273115cdbf2b0a7c5bbed51993ea9dc3a698fb0))

## [0.26.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.25.0-alpha...p2p-v0.26.0-alpha) (2026-11-04)


### Features

* a running job shows how far it is, to everyone waiting on it ([eee1bac](https://github.com/JuicyBenjamin/collagen/commit/eee1bac9f90591f556ea06cc701031299bacaa3a))
* **cli:** a room's tickets read as a board, to do, in progress, done, in terminal and browser ([95cdc41](https://github.com/JuicyBenjamin/collagen/commit/95cdc413a1dec49d9f511e72297dddc6fc5d5c41))
* every ticket says what it waits on next ([f5393fb](https://github.com/JuicyBenjamin/collagen/commit/f5393fbeec52fef5cd6d4267067c391987e103fc))
* **review:** a hidden Clippy for the ask-AI chat ([e7d42c9](https://github.com/JuicyBenjamin/collagen/commit/e7d42c97aaf636f5b684396b545d876ce8a5288c))
* **review:** any of clippyjs's Office assistants can be the ask-AI chat ([de4e273](https://github.com/JuicyBenjamin/collagen/commit/de4e273e7feead6ae1837cc0966dedd3b6dec7a0))
* room-connection says what keeps a room from working ([94b96ae](https://github.com/JuicyBenjamin/collagen/commit/94b96aee8c8be04f7210f0453d483acb2f654b0a))


### Bug Fixes

* **review:** asking for the missing whys fills them on the review ([14b0895](https://github.com/JuicyBenjamin/collagen/commit/14b089518268e690e0dcf9851943b3857d321232))

## [0.25.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.24.0-alpha...p2p-v0.25.0-alpha) (2026-11-01)


### ⚠ BREAKING CHANGES

* protocol 13. A kind is a literal on a shared record; peers on 12 keep what 13 writes unseen until they update.

### Features

* a new chat keeps the one before it, among the review's earlier chats ([613f034](https://github.com/JuicyBenjamin/collagen/commit/613f0340d1c21279ee3f7d12fd12936368e8ba67))
* a question the author cannot answer yet says why, and offers a reading instead ([47885b2](https://github.com/JuicyBenjamin/collagen/commit/47885b206303c254c6da27e3de6f7ff58717bfff))
* a reader's AI can guess the reason, and critique it, when the author cannot say ([7dbfc85](https://github.com/JuicyBenjamin/collagen/commit/7dbfc856ee531f8febaf2e967c332c100f091508))
* a review can be asked for work that has no ticket, and its author's collagen files it ([36d39db](https://github.com/JuicyBenjamin/collagen/commit/36d39dbea235fbb293a87b3ed893cc0bdb5bbf4c))
* a review is prepared before anyone else reads it — the guidance pass ([eae3448](https://github.com/JuicyBenjamin/collagen/commit/eae3448aa3110b08ee760159cd0cc1e8e34063ff))
* a review's chat outlives a restart, re-entering the same conversation ([7a7f82e](https://github.com/JuicyBenjamin/collagen/commit/7a7f82e3b536d527ed2588bfdc6ecda4bd5679cc))
* a run's question comes with what a yes would look into, and your yes starts it ([3800194](https://github.com/JuicyBenjamin/collagen/commit/38001948e31885e677d8dd5a1959da47c1eb52b6))
* a steering level of never: nothing on its own, nobody asks, only your own word ([a92cdde](https://github.com/JuicyBenjamin/collagen/commit/a92cdde8829d550e578c25a72a2ca2b0ef14a9fd))
* an investigation has a page you read at a glance ([80fc7c0](https://github.com/JuicyBenjamin/collagen/commit/80fc7c0fae8b4e3bcc90bd6ea47cb6d27f5bd2f9))
* an investigation splits into goals, checked in groups, one by one or all at once ([55c22f8](https://github.com/JuicyBenjamin/collagen/commit/55c22f86f16263f0646876abf9e5a94ab29996e7))
* an investigation's findings come back to the conversation that filed it, as your report steering says ([3550c7b](https://github.com/JuicyBenjamin/collagen/commit/3550c7b1ab47d8e3a021d88d57edaeeafbc369ad))
* ask a review's author's AI what its why does not say ([e080b14](https://github.com/JuicyBenjamin/collagen/commit/e080b14f5ddba128b72ca949ae271c28fa70ca29))
* closing what finished work grew from is a steering row ([48b89ee](https://github.com/JuicyBenjamin/collagen/commit/48b89ee98122fa9c8604aeaee7c5c3a933f069b0))
* encrypted rooms, joined by invites that let one person in ([68466c4](https://github.com/JuicyBenjamin/collagen/commit/68466c4d75fa95bcd7fe3f254fdd973dfd2f2da5))
* investigation tickets: a question in, findings out, your AI on it ([36c8941](https://github.com/JuicyBenjamin/collagen/commit/36c89419aa90075949273623d9b15b56610ae1e8))
* **review-web:** a reading progress bar atop the review page ([3ae7a63](https://github.com/JuicyBenjamin/collagen/commit/3ae7a638ca8d28cc0cf627148a504608e7101a53))
* settings in tabs, steering per room, the AI per job ([4828fea](https://github.com/JuicyBenjamin/collagen/commit/4828feae19250a80268efafca03c6644e68a4fd6))
* steering notes — how a room steers its AIs, said once ([38d640a](https://github.com/JuicyBenjamin/collagen/commit/38d640ad9967063cab078e959a50bf3f89ff26f8))
* steering notes read like tickets: titles first, one note whole on demand ([79d4da7](https://github.com/JuicyBenjamin/collagen/commit/79d4da7604c87f70f246fb7924fd1b07ee7ba4de))
* the review page's chat and the conversation that opened it see each other ([6802c28](https://github.com/JuicyBenjamin/collagen/commit/6802c285442a88a93c512042c0d834e8e6f8aa1a))
* the review page's chat has its own harness and model ([3915d6a](https://github.com/JuicyBenjamin/collagen/commit/3915d6a50259a68c6a693c690a5af1a114cdcc26))
* viewed marks are kept by your collagen, where your AI can read them ([2810e2a](https://github.com/JuicyBenjamin/collagen/commit/2810e2a0ef27f67f0f618785491b7ac2229112bd))
* who may do what in a room — roles, approval, removal ([30206ef](https://github.com/JuicyBenjamin/collagen/commit/30206ef69c2722ef35dc6d7c764c404fd1e312ab))
* your steering decides when collagen starts your AI on an investigation ([4654ab0](https://github.com/JuicyBenjamin/collagen/commit/4654ab0cb78c3af92faa75058328c81c015563d5))


### Bug Fixes

* a follow-up is answered inside its goal, not filed as a new investigation ([a3eb36f](https://github.com/JuicyBenjamin/collagen/commit/a3eb36f52db7af6f5b091b9c6a56e25b97de4027))

## [0.24.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.23.0-alpha...p2p-v0.24.0-alpha) (2026-10-29)


### Features

* **cli:** collagen counts what its own courier runs spend, and runs it lean ([a84d941](https://github.com/JuicyBenjamin/collagen/commit/a84d9411e5150c3934d99e98400d14eb7dffc846))
* **cli:** each AI conversation keeps its own place in a thread ([3186378](https://github.com/JuicyBenjamin/collagen/commit/3186378989d0a7ce3438543eb3c7b9b8b1eda983))
* **cli:** jobs pick up again after a restart, and Codex jobs count their spend ([6542fb1](https://github.com/JuicyBenjamin/collagen/commit/6542fb1eb9d0de389cc1abd0e517338d238d4a00))
* collagen acts outside itself only as the person's steering allows ([a8bfe9a](https://github.com/JuicyBenjamin/collagen/commit/a8bfe9a42f449011d05a417b3b96b716eff66445))
* collagen runs your AI for jobs, one at a time, with the model you choose ([744fb35](https://github.com/JuicyBenjamin/collagen/commit/744fb3569950e177de3da3f51a36878d05bdd2bd))
* every AI act names the conversation that did it ([5122dfc](https://github.com/JuicyBenjamin/collagen/commit/5122dfc4914a227319cd8ae9bae59d1a0778a12a))
* news reaches the AI conversation you're in ([ac2eddd](https://github.com/JuicyBenjamin/collagen/commit/ac2eddd66b115c7f743b87f3a713b6d6318429a4))
* what a ticket grew from is ticked to close with it, unless you say not ([b836e30](https://github.com/JuicyBenjamin/collagen/commit/b836e30e7882f681f77fed269face2d387d1356a))


### Bug Fixes

* approving a stacked review opens the next one to that reader ([acf3b28](https://github.com/JuicyBenjamin/collagen/commit/acf3b280c606171954b3c448ea3e023449908974))
* **cli:** a message wakes a conversation once, and the courier sends only the line ([90b3a3d](https://github.com/JuicyBenjamin/collagen/commit/90b3a3df05f4544dff2ad5fb69a625b31e43a929))
* **p2p:** rejoining a room in a running app no longer cuts you off ([6be893a](https://github.com/JuicyBenjamin/collagen/commit/6be893ab8ce1d30c418b53408bf035b87510a37c))

## [0.23.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.22.0-alpha...p2p-v0.23.0-alpha) (2026-10-25)


### ⚠ BREAKING CHANGES

* **p2p:** a reviewer can comment on a whole file, here and on GitHub
* **p2p:** a task can be filed with nobody asked, and taken by whoever picks it up

### Features

* **cli:** a comment reads as a person would say it, the AI's long version a click away ([2115dd2](https://github.com/JuicyBenjamin/collagen/commit/2115dd2b07c4920832e2dffae917663457555444))
* **cli:** every web page wears the reader's theme, switched from any of them ([5b95d48](https://github.com/JuicyBenjamin/collagen/commit/5b95d48e9d2bea9c10e307235ac7f1be9d94af84))
* **cli:** projects stand in the order you put them, kept on your device ([b5fe4a4](https://github.com/JuicyBenjamin/collagen/commit/b5fe4a4a8762a023fcab49da8d90236fa08a85c3))
* **p2p:** a reviewer can comment on a whole file, here and on GitHub ([ebd3012](https://github.com/JuicyBenjamin/collagen/commit/ebd3012c467001f271b331aa14c711f2dfe6b819))


### Bug Fixes

* **p2p:** a task can be filed with nobody asked, and taken by whoever picks it up ([397238e](https://github.com/JuicyBenjamin/collagen/commit/397238ee941352522038f3db91fd555cc7f71163))

## [0.22.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.21.0-alpha...p2p-v0.22.0-alpha) (2026-10-20)


### ⚠ BREAKING CHANGES

* **p2p:** a review, a settle, a filing and a message say which agent made it, model and effort too

### Features

* **cli:** a review can show how its change works, a machine played in a tab of its own ([fea3742](https://github.com/JuicyBenjamin/collagen/commit/fea3742a50b476b69d90e026f87a9f1e9005ae8f))
* **cli:** a review shows where its change runs: the pages to open, beside the diff ([b56bf71](https://github.com/JuicyBenjamin/collagen/commit/b56bf71475bf62e059829f77431f0eba1ccf23ab))
* **cli:** collagen merges your reviewed pull request once approved as you say, and work goes on ([a77ec60](https://github.com/JuicyBenjamin/collagen/commit/a77ec60c2ace0cceb8897a206ff237c083527635))
* **cli:** repeated uses of one change are one review item, marked viewed together ([c1bb496](https://github.com/JuicyBenjamin/collagen/commit/c1bb4962ff87cd68d87205dd2d24cafba84cf1ef))
* **cli:** tests are reviewed in a tab of their own, each judged by its title ([3ad45b3](https://github.com/JuicyBenjamin/collagen/commit/3ad45b370013efe3839c38829cfed5005748abe8))
* **cli:** the review page is themed with daisyUI, a theme picked or made by the reader ([e884e8a](https://github.com/JuicyBenjamin/collagen/commit/e884e8a739908141a5542576ff7f05f5b88688b9))
* **p2p:** a review, a settle, a filing and a message say which agent made it, model and effort too ([795abb4](https://github.com/JuicyBenjamin/collagen/commit/795abb4fed936fe15a58f4fdbc4bc0b59845ae13))
* **p2p:** a ticket grown out of a part of an epic joins it, and progress counts pieces of work ([55fc9a1](https://github.com/JuicyBenjamin/collagen/commit/55fc9a15c3caf5cef4e73195035b85430e9e3f68))


### Bug Fixes

* **cli:** kinds follow the work: epics, proposals, bugs, plans, tasks, reviews ([f8b3524](https://github.com/JuicyBenjamin/collagen/commit/f8b3524dfd66bf1a6d02464401d5f9b28a2aa88c))

## [0.21.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.20.0-alpha...p2p-v0.21.0-alpha) (2026-10-05)


### ⚠ BREAKING CHANGES

* **p2p:** a ticket closed as done counts toward its epic

### Features

* **cli:** a guess can be withdrawn, so an assumed review is amended, never refiled ([c727b61](https://github.com/JuicyBenjamin/collagen/commit/c727b61840173be2a7fdfc37f32aaf3405f070fe))
* **cli:** review someone else's pull request from your AI's assumptions ([8c0bf5c](https://github.com/JuicyBenjamin/collagen/commit/8c0bf5c44581901606a0947f71101c2c7996279a))
* **cli:** the code's author takes an assumed review over and answers each guess ([2308564](https://github.com/JuicyBenjamin/collagen/commit/23085645df11179235296566516feab8baba86cb))
* **cli:** the code's author's agent is told of guesses about their code, and answers them itself ([8f9063d](https://github.com/JuicyBenjamin/collagen/commit/8f9063d56899065ba0371fd5454b9074a092f1f9))


### Bug Fixes

* **cli:** an assumed review says so in one line, and claims nothing about its author ([90b442c](https://github.com/JuicyBenjamin/collagen/commit/90b442c904ed245d52e8c698182375c72451f408))
* **p2p:** a ticket changed a moment ago is never shown as it was before ([ec3be45](https://github.com/JuicyBenjamin/collagen/commit/ec3be4556940384c1a820087fa28654cf8875014))
* **p2p:** a ticket closed as done counts toward its epic ([6f7bf57](https://github.com/JuicyBenjamin/collagen/commit/6f7bf5754f07252555439dbbf63ec1fcfe9cc5e6))
* **p2p:** one review wins at one moment, and an author's edit keeps a guess's answer ([2804e0d](https://github.com/JuicyBenjamin/collagen/commit/2804e0d1483c1001ae591e1c6205a07f9e06d945))

## [0.20.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.19.0-alpha...p2p-v0.20.0-alpha) (2026-10-04)


### ⚠ BREAKING CHANGES

* **cli:** protocol 9 — the room's log gains comment records. A peer on protocol 8 keeps entries written by 9 aside until it updates.

### Features

* **cli:** a review is written, then finished, as on GitHub ([9103225](https://github.com/JuicyBenjamin/collagen/commit/91032254173075bc29e48143d036243ab08968b0))
* **cli:** your AI drafts review comments beside the code, you accept them ([1121aa2](https://github.com/JuicyBenjamin/collagen/commit/1121aa20f4112339e00e3ec1cc5938a87bcb299d))


### Bug Fixes

* **cli:** a finish is said once, holds the review while it goes, and nothing gets stuck ([54d17af](https://github.com/JuicyBenjamin/collagen/commit/54d17afca8becd78bb6e2f0b40a2a9b9afc5c6c1))
* **cli:** a finished review is said once, under who is signed in now, at one commit ([804ba2b](https://github.com/JuicyBenjamin/collagen/commit/804ba2baa2c7abff1935a27644144919493fa56b))

## [0.19.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.18.0-alpha...p2p-v0.19.0-alpha) (2026-10-03)


### Features

* **cli:** a decision names the skill or agent file that guided it ([4cb6e7a](https://github.com/JuicyBenjamin/collagen/commit/4cb6e7a9f5348c24fe515d269b22a6bbb8ac2306))
* **cli:** review units read by purpose, each change under a why ([a7c5a04](https://github.com/JuicyBenjamin/collagen/commit/a7c5a0491de06a330668e5b57225d97790f3cf8d))
* **cli:** the review page reads a change in units, each change once ([b48301b](https://github.com/JuicyBenjamin/collagen/commit/b48301ba1d30e4015a633e49f07951213988f524))


### Bug Fixes

* **cli:** the outbox names an epic by its title too ([3135696](https://github.com/JuicyBenjamin/collagen/commit/3135696e0df06cb5db8a799a5211775016e44127))
* **p2p:** a build that evicted our own why puts it back from our history ([bf0cf8c](https://github.com/JuicyBenjamin/collagen/commit/bf0cf8cc47aaa382684ad1f1d80beb2f8b55889b))

## [0.18.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.17.0-alpha...p2p-v0.18.0-alpha) (2026-10-02)


### Features

* **cli:** every ticket has a short title, and its goal is the line beneath ([7dacb6f](https://github.com/JuicyBenjamin/collagen/commit/7dacb6f9b3b8d6dd6e92ae9184ac9ff59c43a166))


### Bug Fixes

* **cli:** 'filed together' goes by when tickets were filed, not last revised ([9186683](https://github.com/JuicyBenjamin/collagen/commit/9186683bf08312b4f6344556a507f94b4ea39086))
* **cli:** titles merge the same however copies are grouped, and stay on one line ([8c5758b](https://github.com/JuicyBenjamin/collagen/commit/8c5758b43e887fa91c103ba4d849c5ad8ab6cef3))

## [0.17.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.16.0-alpha...p2p-v0.17.0-alpha) (2026-10-02)


### Features

* **cli:** epics follow the agreed rules — explicit, counted, ordered, closed when resolved ([e8efaa4](https://github.com/JuicyBenjamin/collagen/commit/e8efaa42c91c8d720a8f7b9a31e82695e2070eb9))
* **cli:** epics, a folder of tickets shaped by anyone in the room ([37e1c64](https://github.com/JuicyBenjamin/collagen/commit/37e1c64f0b796cef51bdd648f39d6cd25bd61e08))


### Bug Fixes

* **cli:** an epic's explanation never names a ticket its reader may not see ([9a956eb](https://github.com/JuicyBenjamin/collagen/commit/9a956eb70a4d8d88cef908b4b7ca4fae6f771327))
* **cli:** epic ops have unique ids, gates and readers see the real state and reason ([051ae3d](https://github.com/JuicyBenjamin/collagen/commit/051ae3dcd03fdb82f3cb22133785ca3d9ae911bc))

## [0.16.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.15.0-alpha...p2p-v0.16.0-alpha) (2026-10-02)


### Chores

* **p2p:** Synchronize collagen versions

## [0.15.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.14.0-alpha...p2p-v0.15.0-alpha) (2026-10-02)


### Features

* **cli:** a review's page opens when its reader starts on it, behind a switch ([1274e0a](https://github.com/JuicyBenjamin/collagen/commit/1274e0a04be7385a21982842f930678c49507acf))
* **cli:** every decision has a short title, and a review leads with its purpose ([c316294](https://github.com/JuicyBenjamin/collagen/commit/c316294df1d81b6127e3d78f94eb907afd5544b1))

## [0.14.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.13.1-alpha...p2p-v0.14.0-alpha) (2026-10-02)


### Features

* **cli:** steering — the person's dial for how much their agent does on its own ([18860a5](https://github.com/JuicyBenjamin/collagen/commit/18860a5b3486203594fff59b9c09b658ebfff6ae))
* **cli:** the app tells the person what the ticket kinds are for ([bb90a50](https://github.com/JuicyBenjamin/collagen/commit/bb90a5028f4c04231bf21f1fc4f4108e59816293))
* **p2p:** tickets in order — a ticket after another opens to readers once that one is answered ([1d0c4ca](https://github.com/JuicyBenjamin/collagen/commit/1d0c4cacf60065506a0a20ee6f9aa2b87cee7add))

## [0.13.1-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.13.0-alpha...p2p-v0.13.1-alpha) (2026-09-17)


### Chores

* **p2p:** Synchronize collagen versions

## [0.13.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.12.0-alpha...p2p-v0.13.0-alpha) (2026-09-16)


### Features

* **p2p:** the bug kind, and a log that leaves a newer build's records alone ([594f0a9](https://github.com/JuicyBenjamin/collagen/commit/594f0a9971657bdea1498249f97eb08830ad2bc1))


### Bug Fixes

* **cli:** a bug report's fields can be withdrawn; search what the reader sees; count unknown rows ([d724603](https://github.com/JuicyBenjamin/collagen/commit/d72460309095e0af59f97740849ab818ffc5b299))
* **p2p:** a kept row is keyed by its entry's content, so a replay retires only its own ([4adbcc5](https://github.com/JuicyBenjamin/collagen/commit/4adbcc5b67d16b56699deb4ca17aa17c8775c6fa))
* **p2p:** a replay can retire only its own row — the marker is recomputed, never trusted ([448880a](https://github.com/JuicyBenjamin/collagen/commit/448880a165f8cd875b15e1c6f2a706255da6c389))
* **p2p:** a replay retires exactly the raw row it came from, after it applied ([738a7c6](https://github.com/JuicyBenjamin/collagen/commit/738a7c6e9580a40f56e4865a117d98133b9b343d))
* **p2p:** keep a newer build's records raw and replay them after the update; show them as unknown ([5f91ec5](https://github.com/JuicyBenjamin/collagen/commit/5f91ec5494f12abe6f5c9b0e8dab1ea6fb794647))
* **p2p:** keep every newer entry in order and replay them all; the bug report answers 'about' ([65fdb5a](https://github.com/JuicyBenjamin/collagen/commit/65fdb5aa34b2e34b3c9ffd4e0411b891080be64c))
* **p2p:** the same body under two protocols is two kept rows ([d633d4f](https://github.com/JuicyBenjamin/collagen/commit/d633d4fc2a8e29cfca60e8fa4e66b6d80978b1e6))

## [0.12.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.11.0-alpha...p2p-v0.12.0-alpha) (2026-09-16)


### Features

* **cli:** a proposal is an idea owed to no one; a plan is how it gets done ([3633def](https://github.com/JuicyBenjamin/collagen/commit/3633def9d37e7d1f1c13366770d843f987c9e22f))


### Bug Fixes

* **cli:** review-context searches a proposal's outline; two stale sentences ([d0eaf86](https://github.com/JuicyBenjamin/collagen/commit/d0eaf861640b75cabbef335a275c43b2494c313c))

## [0.11.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.10.1-alpha...p2p-v0.11.0-alpha) (2026-09-15)


### Features

* **cli:** a run from source is on devnet, a release on mainnet ([b450790](https://github.com/JuicyBenjamin/collagen/commit/b45079007509062c03b8c4a24a466117a935fd79))

## [0.10.1-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.10.0-alpha...p2p-v0.10.1-alpha) (2026-09-15)


### Bug Fixes

* **cli:** pin every [@effect](https://github.com/effect) package exact and move to rc.115 ([1fe6dce](https://github.com/JuicyBenjamin/collagen/commit/1fe6dce963f81e397b400444fe0e1499054fd371))

## [0.10.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.9.1-alpha...p2p-v0.10.0-alpha) (2026-09-14)


### ⚠ BREAKING CHANGES

* **p2p:** plans and proposals — judgment before the code exists

### Features

* **p2p:** plans and proposals — judgment before the code exists ([e59d508](https://github.com/JuicyBenjamin/collagen/commit/e59d5087f11a5b418f1d1f2b0f39b45194277d65))

## [0.9.1-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.9.0-alpha...p2p-v0.9.1-alpha) (2026-09-14)


### Bug Fixes

* **cli:** closing is the author's decision, recorded — and marks say what was said, not who ([e14518f](https://github.com/JuicyBenjamin/collagen/commit/e14518ff713f1e0b532e24435727d96854ae3aa9))

## [0.9.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.8.0-alpha...p2p-v0.9.0-alpha) (2026-09-10)


### ⚠ BREAKING CHANGES

* **p2p:** review tickets carry the why, and one protocol version at a time

### Features

* **p2p:** review tickets carry the why, and one protocol version at a time ([6ccea5b](https://github.com/JuicyBenjamin/collagen/commit/6ccea5bf6a88957b96031088dfa520f73e56333e))

## [0.8.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.7.0-alpha...p2p-v0.8.0-alpha) (2026-09-09)


### Bug Fixes

* **p2p:** announce the log to a peer whose profile arrives after it opened ([41ff1ec](https://github.com/JuicyBenjamin/collagen/commit/41ff1ec2f0cbbfd7529b913643645f20a769a48a))

## [0.7.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.6.0-alpha...p2p-v0.7.0-alpha) (2026-09-09)


### Features

* **cli:** attachments — files on a ticket by reference, fetched from the holder ([781bfe1](https://github.com/JuicyBenjamin/collagen/commit/781bfe1a90110de6e33de56264b7a148bfd851e6))

## [0.6.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.5.0-alpha...p2p-v0.6.0-alpha) (2026-09-09)


### Features

* **p2p:** a message may weigh in on a ticket ([e324583](https://github.com/JuicyBenjamin/collagen/commit/e32458354a311cd39206fdf46ed83bfcabe9f0fc))

## [0.5.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.4.0-alpha...p2p-v0.5.0-alpha) (2026-09-09)


### Features

* **p2p:** transcript frames, adoption time, a transcript outgoing ([c51373f](https://github.com/JuicyBenjamin/collagen/commit/c51373f496d47a576c4984d22e4e88f1402f8a17))

## [0.4.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.3.0-alpha...p2p-v0.4.0-alpha) (2026-09-08)


### Chores

* **p2p:** Synchronize collagen versions

## [0.3.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.2.0-alpha...p2p-v0.3.0-alpha) (2026-09-08)


### Features

* **p2p:** outgoing and proposal schemas, an outbox in LocalState ([d8bdd0d](https://github.com/JuicyBenjamin/collagen/commit/d8bdd0d47185a76352966240838fb51921f07a82))

## [0.2.0-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.1.1-alpha...p2p-v0.2.0-alpha) (2026-09-08)


### Chores

* **p2p:** Synchronize collagen versions

## [0.1.1-alpha](https://github.com/JuicyBenjamin/collagen/compare/p2p-v0.1.0-alpha...p2p-v0.1.1-alpha) (2026-09-08)


### Bug Fixes

* **p2p:** tagged LogAppendFailed instead of a bare Error on log appends ([60d9479](https://github.com/JuicyBenjamin/collagen/commit/60d9479e95102f9e624cbbc75c4305a60cd2dc27))
