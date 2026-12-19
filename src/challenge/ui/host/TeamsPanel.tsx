"use client";

import { ArrowLeftRight, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { HostView, SessionAction, TeamIndex } from "../../shared/types";
import { Btn, Card, ConfirmBtn, TeamDot, field } from "../kit";

type Run = (a: SessionAction) => Promise<void>;

/** Team names and rosters. Each game picks its own players from these. */
export function TeamsPanel({ view, run }: { view: HostView; run: Run }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {([0, 1] as TeamIndex[]).map((t) => (
        <TeamCard key={t} team={t} view={view} run={run} />
      ))}
    </div>
  );
}

function TeamCard({ team, view, run }: { team: TeamIndex; view: HostView; run: Run }) {
  const [name, setName] = useState(view.teams[team].name);
  const [newPlayer, setNewPlayer] = useState("");
  const players = view.players.filter((p) => p.team === team);

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <TeamDot team={view.teams[team]} /> {view.teams[team].name}
          <span className="text-sm font-normal text-neutral-500">({players.length} لاعب)</span>
        </span>
      }
    >
      <label className="mb-1 block text-xs text-neutral-400">اسم الفريق</label>
      <input
        className={field}
        value={name}
        maxLength={30}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => name.trim() && name !== view.teams[team].name && run({ type: "team:rename", team, name })}
      />

      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newPlayer.trim()) return;
          run({ type: "player:add", team, name: newPlayer });
          setNewPlayer("");
        }}
      >
        <input className={field} placeholder="اسم لاعب جديد" value={newPlayer} maxLength={30} onChange={(e) => setNewPlayer(e.target.value)} />
        <Btn tone="primary" type="submit" className="shrink-0">
          <Plus className="size-4" /> أضف
        </Btn>
      </form>

      <ul className="mt-3 flex flex-col gap-2">
        {players.map((p) => (
          <PlayerRow key={p.id} id={p.id} name={p.name} team={team} run={run} />
        ))}
        {players.length === 0 && <li className="py-3 text-center text-sm text-neutral-500">لا يوجد لاعبون بعد.</li>}
      </ul>
    </Card>
  );
}

function PlayerRow({ id, name, team, run }: { id: string; name: string; team: TeamIndex; run: Run }) {
  const [value, setValue] = useState(name);
  return (
    <li className="flex items-center gap-2">
      <input
        className={`${field} py-2`}
        value={value}
        maxLength={30}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => value.trim() && value !== name && run({ type: "player:rename", playerId: id, name: value })}
      />
      <Btn title="انقل للفريق الآخر" onClick={() => run({ type: "player:move", playerId: id, team: team === 0 ? 1 : 0 })}>
        <ArrowLeftRight className="size-4" />
      </Btn>
      <ConfirmBtn ask={`حذف ${name}؟`} title="حذف" onConfirm={() => run({ type: "player:remove", playerId: id })}>
        <Trash2 className="size-4" />
      </ConfirmBtn>
    </li>
  );
}
