import {
  siGithub,
  siGitlab,
  siDocker,
  siKubernetes,
  siFigma,
  siNotion,
  siLinear,
  siVercel,
  siGrafana,
  siPostman,
  siVuedotjs,
  siReact,
} from "simple-icons";
const dev = "开发工具",
  ops = "基础设施",
  design = "设计灵感",
  work = "效率办公";
export const seeds: [
  typeof siGithub,
  string,
  string,
  string,
  string,
  string,
][] = [
  [siGithub, "github.com", dev, "代码托管、开源探索与协作开发", "Git", "协作"],
  [siFigma, "figma.com", design, "界面设计、原型与团队实时协作", "UI", "原型"],
  [siNotion, "notion.so", work, "个人知识库与项目笔记", "笔记", "知识库"],
  [siDocker, "docker.com", ops, "容器镜像与开发环境管理", "容器", "DevOps"],
  [siGitlab, "gitlab.com", dev, "仓库管理与持续集成流水线", "Git", "CI/CD"],
  [siLinear, "linear.app", work, "追踪任务与规划项目进度", "项目", "任务"],
  [siKubernetes, "kubernetes.io", ops, "容器编排与集群运维指南", "K8s", "集群"],
  [siPostman, "postman.com", dev, "调试接口与管理 API 集合", "API", "测试"],
  [siGrafana, "grafana.com", ops, "可观测性与数据可视化", "监控", "图表"],
  [siVercel, "vercel.com", ops, "预览和部署前端项目", "部署", "云"],
  [siReact, "react.dev", dev, "组件开发参考与交互教程", "前端", "文档"],
  [siVuedotjs, "vuejs.org", dev, "渐进式框架与生态工具", "前端", "文档"],
];
export function icon(url: string) {
  try {
    const host = new URL(url).hostname;
    return seeds.find(([, d]) => host === d || host.endsWith("." + d))?.[0];
  } catch {
    return;
  }
}
