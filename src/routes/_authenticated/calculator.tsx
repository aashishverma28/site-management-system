import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/calculator")({
  component: CalculatorPage,
});

type Op = "+" | "−" | "×" | "÷";

function compute(a: number, b: number, op: Op): number {
  switch (op) {
    case "+": return a + b;
    case "−": return a - b;
    case "×": return a * b;
    case "÷": return b === 0 ? NaN : a / b;
  }
}

function CalculatorPage() {
  const [display, setDisplay] = useState("0");
  const [prev, setPrev] = useState<number | null>(null);
  const [op, setOp] = useState<Op | null>(null);
  const [resetNext, setResetNext] = useState(false);
  const [history, setHistory] = useState<string[]>([]);

  function inputDigit(d: string) {
    if (resetNext) {
      setDisplay(d === "." ? "0." : d);
      setResetNext(false);
      return;
    }
    if (d === "." && display.includes(".")) return;
    setDisplay(display === "0" && d !== "." ? d : display + d);
  }

  function chooseOp(next: Op) {
    const current = parseFloat(display);
    if (prev !== null && op && !resetNext) {
      const result = compute(prev, current, op);
      setHistory((h) => [`${prev} ${op} ${current} = ${result}`, ...h].slice(0, 20));
      setDisplay(String(result));
      setPrev(result);
    } else {
      setPrev(current);
    }
    setOp(next);
    setResetNext(true);
  }

  function equals() {
    if (prev === null || op === null) return;
    const current = parseFloat(display);
    const result = compute(prev, current, op);
    setHistory((h) => [`${prev} ${op} ${current} = ${result}`, ...h].slice(0, 20));
    setDisplay(String(result));
    setPrev(null);
    setOp(null);
    setResetNext(true);
  }

  function clear() {
    setDisplay("0"); setPrev(null); setOp(null); setResetNext(false);
  }

  function percent() {
    setDisplay(String(parseFloat(display) / 100));
    setResetNext(true);
  }

  function toggleSign() {
    setDisplay(display.startsWith("-") ? display.slice(1) : display === "0" ? "0" : "-" + display);
  }

  const buttons: Array<{ label: string; onClick: () => void; variant?: "op" | "fn" | "eq" }> = [
    { label: "AC", onClick: clear, variant: "fn" },
    { label: "±", onClick: toggleSign, variant: "fn" },
    { label: "%", onClick: percent, variant: "fn" },
    { label: "÷", onClick: () => chooseOp("÷"), variant: "op" },
    { label: "7", onClick: () => inputDigit("7") },
    { label: "8", onClick: () => inputDigit("8") },
    { label: "9", onClick: () => inputDigit("9") },
    { label: "×", onClick: () => chooseOp("×"), variant: "op" },
    { label: "4", onClick: () => inputDigit("4") },
    { label: "5", onClick: () => inputDigit("5") },
    { label: "6", onClick: () => inputDigit("6") },
    { label: "−", onClick: () => chooseOp("−"), variant: "op" },
    { label: "1", onClick: () => inputDigit("1") },
    { label: "2", onClick: () => inputDigit("2") },
    { label: "3", onClick: () => inputDigit("3") },
    { label: "+", onClick: () => chooseOp("+"), variant: "op" },
    { label: "0", onClick: () => inputDigit("0") },
    { label: ".", onClick: () => inputDigit(".") },
    { label: "=", onClick: equals, variant: "eq" },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Calculator</h1>
        <p className="text-sm text-muted-foreground">Quick on-site arithmetic with running history.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardContent className="p-4">
            <div className="rounded-lg bg-foreground/95 px-4 py-6 text-right font-mono text-3xl text-background break-all">
              {display}
            </div>
            <div className="mt-4 grid grid-cols-4 gap-2">
              {buttons.map((b, i) => (
                <Button
                  key={i}
                  variant="outline"
                  onClick={b.onClick}
                  className={cn(
                    "h-14 text-lg",
                    b.label === "0" && "col-span-2",
                    b.variant === "op" && "bg-primary/10 text-primary hover:bg-primary/20 border-primary/20",
                    b.variant === "fn" && "bg-muted",
                    b.variant === "eq" && "bg-primary text-primary-foreground hover:bg-primary/90 border-primary"
                  )}
                >
                  {b.label}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">History</CardTitle>
            {history.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setHistory([])}>Clear</Button>
            )}
          </CardHeader>
          <CardContent>
            {history.length === 0 ? (
              <p className="text-sm text-muted-foreground">Calculations will appear here.</p>
            ) : (
              <ScrollArea className="h-72 pr-3">
                <ul className="space-y-1 font-mono text-sm">
                  {history.map((h, i) => (
                    <li key={i} className="rounded bg-muted/40 px-2 py-1">{h}</li>
                  ))}
                </ul>
              </ScrollArea>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
