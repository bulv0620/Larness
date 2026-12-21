import type { HostMetrics } from "@larness/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
import { bootstrapData } from "@/test/appShellFixture";
import { AboutPage } from "./AboutPage";

const mocks = vi.hoisted(() => ({
  fetchHostMetrics: vi.fn<() => Promise<HostMetrics>>(),
}));

vi.mock("@/lib/systemApi", () => ({
  fetchHostMetrics: mocks.fetchHostMetrics,
  fetchServerHost: vi.fn(),
}));

vi.mock("@/lib/useServerHost", () => ({
  useServerHost: () => ({ hostname: "studio.local", platform: "macos", arch: "arm64" }),
}));

vi.mock("@/lib/queries", () => ({
  useSnapshot: () => ({
    data: {
      host: {
        cpuPercent: 0,
        memoryUsedBytes: 0,
        memoryTotalBytes: 0,
        diskUsedBytes: 0,
        diskTotalBytes: 0,
        sampledAt: 0,
      },
    },
  }),
}));

const GIB = 1024 ** 3;

function metrics(overrides: Partial<HostMetrics> = {}): HostMetrics {
  return {
    cpuPercent: 23.4,
    memoryUsedBytes: 10 * GIB,
    memoryTotalBytes: 16 * GIB,
    diskUsedBytes: 300 * GIB,
    diskTotalBytes: 460 * GIB,
    sampledAt: 1_700_000_000_000,
    ...overrides,
  };
}

function renderAbout(
  options: { version?: string; bootstrap?: ReturnType<typeof bootstrapData> } = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  if (options.bootstrap !== undefined) {
    client.setQueryData(["bootstrap"], options.bootstrap);
  }
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/?view=settings&section=about"]}>
        <AboutPage version={options.version} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mocks.fetchHostMetrics.mockReset();
});

it("shows the real version, host identity, source and formatted server metrics", async () => {
  mocks.fetchHostMetrics.mockResolvedValue(metrics());
  renderAbout({ bootstrap: bootstrapData({ app: { name: "Larness", version: "1.2.3" } }) });

  expect(screen.getByRole("heading", { level: 1, name: "关于 Larness" })).toBeInTheDocument();
  expect(screen.getByText("1.2.3")).toBeInTheDocument();
  expect(screen.getByText("studio")).toBeInTheDocument();
  expect(screen.getByText("macOS · arm64")).toBeInTheDocument();
  expect(screen.getByText(window.location.host)).toBeInTheDocument();
  expect(screen.getByText("已初始化")).toBeInTheDocument();

  expect(await screen.findByText("23%")).toBeInTheDocument();
  expect(screen.getByText("10.0 / 16 GB")).toBeInTheDocument();
  expect(screen.getByText("300 / 460 GB")).toBeInTheDocument();
  expect(await screen.findByText("运行中")).toBeInTheDocument();
});

it("uses the passed real version when cached bootstrap is absent and reports unknown versions honestly", () => {
  mocks.fetchHostMetrics.mockReturnValue(new Promise(() => undefined));
  const view = renderAbout({ version: "2.3.4" });
  expect(screen.getByText("2.3.4")).toBeInTheDocument();
  view.unmount();

  renderAbout({ bootstrap: bootstrapData({ app: { name: "Larness", version: "0.0.0" } }) });
  expect(screen.getByText("版本未知")).toBeInTheDocument();
});

it("renders dashes instead of fake zero metrics until a sample arrives", () => {
  mocks.fetchHostMetrics.mockReturnValue(new Promise(() => undefined));
  renderAbout({ bootstrap: bootstrapData() });
  expect(screen.getByText("连接中")).toBeInTheDocument();
  expect(screen.getByText("CPU").parentElement).toHaveTextContent("CPU—");
  expect(screen.getByText("内存").parentElement).toHaveTextContent("内存—");
  expect(screen.getByText("磁盘").parentElement).toHaveTextContent("磁盘—");
  expect(screen.getByText("采样时间").parentElement).toHaveTextContent("采样时间—");
  expect(screen.queryByText("0%")).toBeNull();
});

it("turns CPU and memory numbers danger-colored above 90 percent and reports an unavailable service", async () => {
  mocks.fetchHostMetrics.mockResolvedValue(
    metrics({ cpuPercent: 96, memoryUsedBytes: 15.2 * GIB, memoryTotalBytes: 16 * GIB }),
  );
  const view = renderAbout({ bootstrap: bootstrapData() });
  const cpu = await screen.findByText("96%");
  expect(cpu).toHaveClass("text-ds-danger");
  expect(screen.getByText("15.2 / 16 GB")).toHaveClass("text-ds-danger");
  expect(await screen.findByText("运行中")).toBeInTheDocument();
  view.unmount();

  mocks.fetchHostMetrics.mockRejectedValue(new Error("offline"));
  renderAbout({ bootstrap: bootstrapData() });
  await waitFor(() => expect(screen.getByText("不可用")).toBeInTheDocument());
  expect(screen.getByText("CPU").parentElement).toHaveTextContent("CPU—");
});
