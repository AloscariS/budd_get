import { useState } from "react";
import type { Group, DeletionPreview } from "../../lib/api";

type Props = {
  group: Group;
  counts: DeletionPreview;
  groups: Group[];
};

export default function GroupRemoval({ group, counts, groups }: Props) {
  const members = counts.members;
  const destinations = groups.filter(
    (g) => g.id !== group.id && g.kind === group.kind,
  );
  const [action, setAction] = useState("ungroup");
  const [movements, setMovements] = useState("unknown");
  const [confirmed, setConfirmed] = useState(false);
  return (
    <>
      {counts.budgets > 0 && (
        <p>
          Verranno eliminati anche i budget del gruppo “{group.name}” (
          {counts.budgets}).
        </p>
      )}
      {counts.categories ? (
        <>
          <label>
            Categorie del gruppo ({counts.categories})
            <select
              name="action"
              value={action}
              onChange={(event) => {
                setAction(event.target.value);
                setMovements("unknown");
                setConfirmed(false);
              }}
            >
              <option value="ungroup">Mantieni senza gruppo</option>
              <option value="transfer" disabled={!destinations.length}>
                Trasferisci ad altri gruppi
              </option>
              <option value="delete">Elimina le categorie</option>
            </select>
          </label>
          {!destinations.length && (
            <small>
              Per trasferire le categorie, crea prima un altro gruppo dello
              stesso tipo.
            </small>
          )}
          {action === "transfer" ? (
            members.map((c) => (
              <label key={c.id}>
                Destinazione per “{c.name}”
                <select
                  name={"destination-" + c.id}
                  defaultValue=""
                  required
                  onChange={() => setConfirmed(false)}
                >
                  <option value="" disabled>
                    Scegli un gruppo
                  </option>
                  {destinations.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </label>
            ))
          ) : (
            <p>{members.map((c) => c.name).join(" · ")}</p>
          )}
          {action === "delete" ? (
            <>
              {counts.category_budgets > 0 && (
                <p>
                  Verranno eliminati anche i budget delle categorie (
                  {counts.category_budgets}).
                </p>
              )}
              {counts.transactions ? (
                <label>
                  Movimenti associati ({counts.transactions})
                  <select
                    name="movements"
                    value={movements}
                    onChange={(event) => {
                      setMovements(event.target.value);
                      setConfirmed(false);
                    }}
                  >
                    <option value="unknown">Mantieni senza categoria</option>
                    <option value="delete">Elimina definitivamente</option>
                  </select>
                </label>
              ) : (
                <input type="hidden" name="movements" value="unknown" />
              )}
            </>
          ) : (
            <p>
              Le categorie conservano il tipo, i movimenti (
              {counts.transactions}) e i budget individuali (
              {counts.category_budgets}).
            </p>
          )}
        </>
      ) : (
        <input type="hidden" name="action" value="ungroup" />
      )}
      <label className="check-inline">
        <input
          type="checkbox"
          name="confirmed"
          required
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        Confermo l’eliminazione definitiva del gruppo “{group.name}”
        {action === "delete" &&
          (movements === "delete"
            ? ", delle categorie e dei movimenti associati"
            : " e delle sue categorie")}
        .
      </label>
    </>
  );
}
