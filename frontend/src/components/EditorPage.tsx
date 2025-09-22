import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Code,
  ArrowLeft,
  Play,
  FileText,
  Folder,
  FolderOpen,
  ChevronRight,
  ChevronDown,
  Loader2,
} from "lucide-react";
import Monaco from "@monaco-editor/react";
import axios from "axios";
import { BACKEND_URL } from "../config";
import { Step, File, StepType } from "../types";
import { parseXml } from "../steps";
import { processSteps, syncFileContent } from "../helper/fileTreeUtils";
import { useWebContainer } from "../hooks/useWebContainer";
import { convertFilesToWebContainerTree, createBasicWebProject } from "../utils/webContainerUtils";

const EditorPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<"code" | "preview">("code");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<number>>(
    new Set([1])
  );
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);

  const prompt = location.state?.prompt || "";
  const {
    container,
    isBooting,
    error: webContainerError,
    url: previewUrl,
    mountFiles,
    installDependencies,
    startDevServer,
    writeFile
  } = useWebContainer();

  // Mock data for demonstration
  const [steps, setSteps] = useState<Step[]>([]);

  const appContent = `import React from 'react';\n\nfunction App() {\n  return (\n    <div className="min-h-screen bg-gradient-to-br from-blue-600 to-purple-700 text-white">\n      <header className="container mx-auto px-6 py-8">\n        <h1 className="text-4xl font-bold text-center">Welcome to Your Website</h1>\n      </header>\n      <main className="container mx-auto px-6 py-16">\n        <div className="text-center">\n          <p className="text-xl mb-8">This is your AI-generated website!</p>\n          <button className="bg-white text-blue-600 px-8 py-3 rounded-lg font-semibold hover:bg-gray-100 transition-colors">\n            Get Started\n          </button>\n        </div>\n      </main>\n    </div>\n  );\n}\n\nexport default App;`;
  const dummyContent = `import React from 'react';\n\nconst Header: React.FC = () => {\n  return (\n    <header className="bg-gray-800 text-white p-4">\n      <h1 className="text-2xl font-bold">My Website</h1>\n    </header>\n  );\n};\n\nexport default Header;`;
  const stylesContent = `/* Global Styles */\n* {\n  margin: 0;\n  padding: 0;\n  box-sizing: border-box;\n}\n\nbody {\n  font-family: 'Inter', sans-serif;\n  line-height: 1.6;\n}\n\n.container {\n  max-width: 1200px;\n  margin: 0 auto;\n}`;
  const indexContent = `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>AI Generated Website</title>\n  <script src="https://cdn.tailwindcss.com"></script>\n</head>\n<body>\n  <div id="root"></div>\n</body>\n</html>`;
  const packageContent = `{\n  "name": "ai-generated-website",\n  "version": "1.0.0",\n  "description": "An AI-generated website",\n  "main": "index.js",\n  "scripts": {\n    "start": "react-scripts start",\n    "build": "react-scripts build"\n  },\n  "dependencies": {\n    "react": "^18.2.0",\n    "react-dom": "^18.2.0"\n  }\n}`;

  const [files, setFiles] = useState<File[]>([
    {
      id: 1,
      name: "src",
      type: "folder",
      path: "/src",
      children: [
        {
          id: 2,
          name: "App.tsx",
          type: "file",
          parentId: 1,
          content: appContent,
          path: "/src/App.tsx",
        },
        {
          id: 5,
          name: "components",
          type: "folder",
          parentId: 1,
          path: "/src/components",
          children: [
            {
              id: 6,
              name: "Header.tsx",
              type: "file",
              parentId: 5,
              content: dummyContent,
              path: "/src/components/Header.tsx",
            },
            {
              id: 7,
              name: "Footer.tsx",
              type: "file",
              parentId: 5,
              content: dummyContent,
              path: "/src/components/Footer.tsx",
            },
          ],
        },
        {
          id: 8,
          name: "styles.css",
          type: "file",
          parentId: 1,
          content: stylesContent,
          path: "/src/styles.css",
        },
      ],
    },
    {
      id: 3,
      name: "index.html",
      type: "file",
      content:  indexContent,
      path: "/index.html",
    },
    {
      id: 4,
      name: "package.json",
      type: "file",
      content: packageContent,
      path: "/package.json",
    },
  ]);

  async function init() {
    const response = await axios.post(`${BACKEND_URL}/template`, { prompt });

    const { prompts, uiPrompt } = response.data;

    // Parse the XML response to extract steps
    const parsedSteps = parseXml(uiPrompt);
    setSteps(
      parsedSteps.map((step) => ({
        ...step,
        status: "pending",
      }))
    );

    //Make a call to chats endpoint to send prompt to the llm
    await axios.post(`${BACKEND_URL}/chat`, {
      messages: [...prompts, prompt].map((content) => ({
        role: "user",
        content,
      })),
    });
  }

  useEffect(() => {
    // Process pending CreateFile and CreateFolder steps
    const pendingCreateSteps = steps.filter(step => 
      step.status === 'pending' && 
      (step.type === StepType.CreateFile || step.type === StepType.CreateFolder)
    );

    let updatedFiles = files;
    let updatedSteps = steps;

    // Process create steps if any exist
    if (pendingCreateSteps.length > 0) {
      const processResult = processSteps(steps, files);
      updatedFiles = processResult.updatedFiles;
      updatedSteps = processResult.updatedSteps;
      
      // Auto-expand newly created folders
      const newFolders = updatedFiles.filter(file => 
        file.type === 'folder' && 
        !files.some(existingFile => existingFile.id === file.id)
      );
      
      if (newFolders.length > 0) {
        setExpandedFolders(prev => {
          const newSet = new Set(prev);
          newFolders.forEach(folder => newSet.add(folder.id));
          return newSet;
        });
      }
    }

    // Synchronize file content with step code changes
    const syncedFiles = syncFileContent(updatedSteps, updatedFiles);
    
    // Update states only if there were actual changes
    if (updatedFiles !== files) {
      setFiles(syncedFiles);
    } else if (syncedFiles !== files) {
      setFiles(syncedFiles);
    }
    
    if (updatedSteps !== steps) {
      setSteps(updatedSteps);
    }
  }, [steps, files]);

  useEffect(() => {
    init();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Initialize WebContainer with project files
  useEffect(() => {
    const initializeWebContainer = async () => {
      if (!container) return;

      try {
        setIsPreviewLoading(true);

        // Convert files to WebContainer format
        const fileTree = convertFilesToWebContainerTree(files);

        // If no files, use basic project structure
        const projectTree = Object.keys(fileTree).length > 0 ? fileTree : createBasicWebProject();

        // Mount files
        await mountFiles(projectTree);

        // Install dependencies
        await installDependencies();

        // Start dev server
        await startDevServer();

      } catch (error) {
        console.error('Failed to initialize WebContainer:', error);
      } finally {
        setIsPreviewLoading(false);
      }
    };

    initializeWebContainer();
  }, [container, files, mountFiles, installDependencies, startDevServer]);

  // Update file content in WebContainer when files change
  useEffect(() => {
    const updateFileInContainer = async () => {
      if (!container || !selectedFile || selectedFile.type === 'folder') return;

      try {
        await writeFile(selectedFile.path, selectedFile.content || '');
      } catch (error) {
        console.error('Failed to update file in WebContainer:', error);
      }
    };

    updateFileInContainer();
  }, [container, selectedFile, writeFile]);

  useEffect(() => {
    // Find the first file in the structure
    const findFirstFile = (fileList: File[]): File | null => {
      for (const file of fileList) {
        if (file.type === "file") {
          return file;
        }
        if (file.children) {
          const childFile = findFirstFile(file.children);
          if (childFile) return childFile;
        }
      }
      return null;
    };

    const firstFile = findFirstFile(files);
    if (firstFile) {
      setSelectedFile(firstFile);
    }
  }, [files]);

  const toggleFolder = (folderId: number) => {
    setExpandedFolders((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(folderId)) {
        newSet.delete(folderId);
      } else {
        newSet.add(folderId);
      }
      return newSet;
    });
  };

  const renderFileTree = (fileList: File[], depth = 0) => {
    return fileList.map((file) => (
      <div key={file.id}>
        <button
          onClick={() => {
            if (file.type === "folder") {
              toggleFolder(file.id);
            } else {
              setSelectedFile(file);
            }
          }}
          className={`w-full text-left p-2 rounded-lg hover:bg-gray-700 transition-colors flex items-center space-x-2 ${
            selectedFile?.id === file.id
              ? "bg-blue-900/30 border border-blue-700"
              : ""
          }`}
          style={{ paddingLeft: `${12 + depth * 16}px` }}
        >
          {file.type === "folder" ? (
            <>
              {expandedFolders.has(file.id) ? (
                <ChevronDown className="w-4 h-4 text-gray-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-gray-400" />
              )}
              {expandedFolders.has(file.id) ? (
                <FolderOpen className="w-4 h-4 text-blue-400" />
              ) : (
                <Folder className="w-4 h-4 text-blue-400" />
              )}
            </>
          ) : (
            <>
              <div className="w-4 h-4" />
              <FileText className="w-4 h-4 text-gray-400" />
            </>
          )}
          <span className="text-sm">{file.name}</span>
        </button>
        {file.type === "folder" &&
          file.children &&
          expandedFolders.has(file.id) && (
            <div>{renderFileTree(file.children, depth + 1)}</div>
          )}
      </div>
    ));
  };

  const renderPreview = () => {
    // Show loading state while WebContainer is booting or initializing
    if (isBooting || isPreviewLoading) {
      return (
        <div className="flex items-center justify-center h-full text-gray-400">
          <div className="flex flex-col items-center space-y-4">
            <Loader2 className="w-8 h-8 animate-spin" />
            <span>
              {isBooting ? 'Initializing WebContainer...' : 'Setting up preview...'}
            </span>
          </div>
        </div>
      );
    }

    // Show error state
    if (webContainerError) {
      return (
        <div className="flex items-center justify-center h-full text-red-400">
          <div className="text-center">
            <p className="mb-2">Failed to initialize WebContainer</p>
            <p className="text-sm text-gray-500">{webContainerError}</p>
          </div>
        </div>
      );
    }

    // Show preview if URL is available
    if (previewUrl) {
      return (
        <div className="w-full h-full bg-white">
          <iframe
            src={previewUrl}
            className="w-full h-full border-0"
            title="Live Preview"
            allow="cross-origin-isolated"
          />
        </div>
      );
    }

    // Fallback message
    return (
      <div className="flex items-center justify-center h-full text-gray-400">
        <span>Preparing preview...</span>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col">
      {/* Header */}
      <header className="bg-gray-800 border-b border-gray-700 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <button
              onClick={() => navigate("/")}
              className="flex items-center space-x-2 text-gray-300 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <div className="flex items-center space-x-2">
              <Code className="w-6 h-6 text-blue-400" />
              <h1 className="text-xl font-bold">WebBuilder</h1>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <button className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-lg flex items-center space-x-2 transition-colors">
              <Play className="w-4 h-4" />
              <span>Deploy</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex">
        {/* Steps Section - 25% */}
        <div className="w-1/4 bg-gray-800 border-r border-gray-700 p-4">
          <h2 className="text-lg font-semibold mb-4 flex items-center">
            <ChevronRight className="w-5 h-5 mr-2" />
            Generation Steps
          </h2>
          <div className="space-y-3">
            {steps.map((step) => (
              <div
                key={step.id}
                className={`flex items-center space-x-3 p-3 rounded-lg ${
                  step.status === "completed"
                    ? "bg-green-900/30 border border-green-700"
                    : step.status === "current"
                    ? "bg-blue-900/30 border border-blue-700"
                    : "bg-gray-700/30 border border-gray-600"
                }`}
              >
                <div
                  className={`w-3 h-3 rounded-full ${
                    step.status === "completed"
                      ? "bg-green-500"
                      : step.status === "current"
                      ? "bg-blue-500 animate-pulse"
                      : "bg-gray-500"
                  }`}
                />
                <span className="text-sm">{step.title}</span>
              </div>
            ))}
          </div>

          {/* Prompt Display */}
          <div className="mt-8">
            <h3 className="text-sm font-medium text-gray-400 mb-2">
              Original Prompt:
            </h3>
            <div className="bg-gray-700/50 rounded-lg p-3 text-sm text-gray-300 max-h-32 overflow-y-auto">
              {prompt}
            </div>
          </div>
        </div>

        {/* Files Section - 25% */}
        <div className="w-1/4 bg-gray-800 border-r border-gray-700 p-4">
          <h2 className="text-lg font-semibold mb-4 flex items-center">
            <Folder className="w-5 h-5 mr-2" />
            Files
          </h2>
          <div className="space-y-1">{renderFileTree(files)}</div>
        </div>

        {/* Code/Preview Section - 50% */}
        <div className="w-1/2 flex flex-col">
          {/* Tab Bar */}
          <div className="bg-gray-800 border-b border-gray-700 px-4 py-2">
            <div className="flex space-x-1">
              <button
                onClick={() => setActiveTab("code")}
                className={`px-4 py-2 rounded-lg text-sm transition-colors ${
                  activeTab === "code"
                    ? "bg-blue-600 text-white"
                    : "text-gray-400 hover:text-white hover:bg-gray-700"
                }`}
              >
                Code
              </button>
              <button
                onClick={() => setActiveTab("preview")}
                className={`px-4 py-2 rounded-lg text-sm transition-colors ${
                  activeTab === "preview"
                    ? "bg-blue-600 text-white"
                    : "text-gray-400 hover:text-white hover:bg-gray-700"
                }`}
              >
                Preview
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 bg-gray-900">
            {activeTab === "code" ? (
              selectedFile ? (
                <Monaco
                  height="100%"
                  language={
                    selectedFile.name.endsWith(".tsx") ||
                    selectedFile.name.endsWith(".ts")
                      ? "typescript"
                      : selectedFile.name.endsWith(".html")
                      ? "html"
                      : selectedFile.name.endsWith(".css")
                      ? "css"
                      : "plaintext"
                  }
                  value={selectedFile.content || ""}
                  theme="vs-dark"
                  options={{
                    minimap: { enabled: false },
                    fontSize: 14,
                    lineNumbers: "on",
                    roundedSelection: false,
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                  }}
                />
              ) : (
                <div className="flex items-center justify-center h-full text-gray-400">
                  Select a file to view its code
                </div>
              )
            ) : (
              renderPreview()
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default EditorPage;
