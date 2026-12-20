# Identity & devices

## A person is a key

An identity is a keypair made on first run, kept per profile at
`~/.config/collagen/identity-<profile>.json`, plus a display name. There is no login:
whoever runs collagen with that file is that person. Tickets, messages and a room's roles
name a person by that key.

## One person, several machines <Badge type="tip" text="live" />

One person can be on a second machine. Each machine keeps a key of its own;
signed acts say which machines are the person's, and every room they are in reads them.
To the others it is one person: one entry in the roster, one member, whichever machine.

**Add a machine.** On the machine already in use, open **identity** (`i`) and press
`ctrl+d`: a device code is on the clipboard. On the other machine:

```sh
collagen connect-device <code>
```

It comes up as the same person, in the same rooms, under the same name. The code lets one machine in, for
ten minutes; the two need no room in common. If collagen is already running on the other
machine, the same command hands the code to it and it switches at once.

The agent can do both halves: `device-code` makes the code, `take-identity` with
`code` uses it. Two machines already in one room can also do it by name —
`share-identity` on one, `take-identity` on the other, each naming the other, within
five minutes. Either half alone does nothing.

**What the machines share.** Rooms (one entered or left on one machine is
entered or left on the others, a machine that was off included), the name, and the
list of devices. They share it through a log only those devices can read.

**What they do not share.** The agent's conversations stay on the machine they are in:
a message for the person reaches every machine, and wakes only a conversation that listens for
it. [Steering](./conversations#steering-how-much-the-agent-does-on-its-own) is per
machine too, so a new machine does nothing in the person's name until turned up there.

## The parent device

One device is the parent: the first one, until that is handed on. Only
the parent makes device codes, puts a device out, and hands the parent's part to another
device (`set-device`, or ask the agent). `devices` lists them: which is this one, which
the parent. Any device can rename any device.

**Putting a device out** is for a machine no longer had. Nothing it does counts as
the person from then; every room they are in moves to a key it is not given, and so does
the devices' shared log. It keeps what it had already read, and reads nothing after.
It is not undone.

**Handing the parent's part on** makes another device the parent and this one ordinary;
the new parent can then put the old one out. Do it before retiring the first machine.

## What is not there yet

- **A lost parent.** With the parent gone and its part not handed on, nobody can add or
  put out devices; the existing ones keep working. There is no recovery phrase.
- **Earlier work.** Tickets a machine filed as someone else before it joined stay
  under that earlier key. Add a machine before working on it.
- **Logging out.** A machine cannot yet forget its person on its own; put it out from the parent.
