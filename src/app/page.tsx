export default function Home() {
  return (
    <main className="mx-auto flex max-w-2xl flex-1 flex-col justify-center gap-4 p-8">
      <h1 className="text-4xl font-bold">Twiggy Genie</h1>
      <p className="text-lg text-zinc-600">
        Order food from any AI assistant over MCP, or chat with Genie. Under construction.
      </p>
      <ul className="list-disc pl-6 text-zinc-700">
        <li>
          MCP endpoint: <code>/mcp</code> (Streamable HTTP, bearer token)
        </li>
        <li>
          Test token: <code>POST /api/eval/token</code>
        </li>
      </ul>
    </main>
  );
}
