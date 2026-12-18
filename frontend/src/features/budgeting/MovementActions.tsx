import { useRef, useState } from "react";
import { FileSpreadsheet, PenLine, Plus } from "lucide-react";
import { useDismissible } from "./useDismissible";
export default function MovementActions({
  single,
  excel,
}: {
  single: () => void;
  excel: () => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useDismissible(open, panel, trigger, () => setOpen(false));
  function select(action: () => void) {
    setOpen(false);
    action();
  }
  return (
    <div
      ref={panel}
      className="quick-add"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setOpen(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setOpen(false);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        className="movement-fab"
        ref={trigger}
        aria-label="Nuovo movimento"
        aria-expanded={open}
        onClick={(e) => {
          if (
            e.nativeEvent instanceof PointerEvent &&
            e.nativeEvent.pointerType === "touch"
          )
            setOpen(!open);
          else select(single);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        <Plus aria-hidden="true" size={30} strokeWidth={2.5} />
      </button>
      {open && (
        <div className="quick-options">
          <div className="card">
            <button onClick={() => select(excel)}>
              <FileSpreadsheet size={19} />
              Importa da Excel
            </button>
            <button onClick={() => select(single)}>
              <PenLine size={19} />
              Inserisci a mano
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
