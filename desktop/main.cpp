#include <render/Window.hpp>
#include <render/ProductShowcase.hpp>
#include <SDL3/SDL_mouse.h>
#include <SDL3/SDL_keyboard.h>
#include <mach-o/dyld.h>
#include <fstream>
#include <iostream>
#include <chrono>
#include <thread>
#include <atomic>
#include <SDL3/SDL_events.h>
#include <cmath>
#include <limits.h>

int main(int argc, char** argv) try {
    char path[PATH_MAX];
    uint32_t size = sizeof(path);
    if (_NSGetExecutablePath(path, &size)) throw std::runtime_error("Executable path too long");
    render::WindowConfig config;
    config.title = "Shipyard | 1-6: Originals | F1-F8: Fleet";
    config.width = 960;
    config.height = 600;
    render::Window window(config);
    const int seeds[]={3701,815,271,932,483,724,476104,401841,643138,535539,320004,107893,815846,422719};
    render::SceneGeometryPose glowPose;
    std::vector<float> glowBase,glowMotion;
    float glowPeriod=0;
    using Clock=std::chrono::steady_clock;
    auto glowStart=Clock::now();
    auto loadShip=[&](int index){
        std::ifstream input(std::filesystem::canonical(path).parent_path() / "../Resources" / ("ship-"+std::to_string(seeds[index])+".mesh"));
        input.exceptions(std::ios::failbit | std::ios::badbit);
        std::vector<render::SceneAsset> assets;
        std::vector<render::SceneInstance> instances;
        glowPeriod=0; glowStart=Clock::now();
        int count;
        input >> count;
        while (count--) {
            render::SceneAsset asset;
            auto geometry = std::make_shared<render::SceneGeometry>();
            render::Material material;
            size_t vertices, copies;
            input >> asset.id >> vertices >> copies;
            for (auto& value : material.baseColor) input >> value;
            for (auto& value : material.emissive) input >> value;
            float period;
            input >> material.metallic >> material.roughness >> period;
            if(asset.id=="studio-floor")material.alphaMode=render::AlphaMode::Blend;
            geometry->materials.push_back(material);
            geometry->vertices.resize(vertices);
            for (auto& vertex : geometry->vertices) {
                for (auto& v : vertex.position) input >> v;
                for (auto& v : vertex.normal) input >> v;
            }
            if(period>0){
                glowPeriod=period;
                glowBase.clear();glowPose.normals.clear();
                for(const auto& vertex:geometry->vertices){
                    glowBase.insert(glowBase.end(),vertex.position.begin(),vertex.position.end());
                    glowPose.normals.insert(glowPose.normals.end(),vertex.normal.begin(),vertex.normal.end());
                }
                glowPose.positions=glowBase;glowMotion.resize(4*vertices);
                for(auto& v:glowMotion)input>>v;
            }
            asset.geometry = geometry;
            asset.sourceSpace = true;
            assets.push_back(asset);
            for (size_t i = 0; i < copies; ++i) {
                render::SceneInstance part;
                part.assetId = asset.id;
                part.id = asset.id + std::to_string(i);
                input >> part.world[12] >> part.world[13] >> part.world[14];
                instances.push_back(part);
            }
        }
        const auto floor=assets.back();
        const float floorY=floor.geometry->vertices.front().position[1];
        instances.back().castShadow=false;
        const auto shipCount=instances.size()-1;
        for(size_t i=0;i<shipCount;i++){
            auto reflection=instances[i];
            reflection.id="reflection-"+reflection.id;
            reflection.world[5]=-1;
            reflection.world[13]=2*floorY-reflection.world[13];
            reflection.castShadow=false;
            instances.push_back(reflection);
        }
        window.SetScene(assets, instances);
    };
    int selected=0;
    loadShip(selected);
    window.SetLighting(render::LightingMode::PBR);
    window.SetClearColor({.26f,.26f,.26f,1});
    auto preset=render::MakeProductShowcaseSettings();
    window.LoadEnvironment(std::filesystem::canonical(path).parent_path() / "../Resources/CleanStudio.nenv");
    window.SetEnvironment({-32,.70f,0,false});
    render::SceneLight key,strip,rim;
    key.id="softbox"; key.type=render::LightType::Rectangle;
    key.position={-2.8f,3.6f,1.2f}; key.direction={2.8f,-3.6f,-1.2f};
    key.width=3.6f; key.height=4.6f; key.color={1,.93f,.85f}; key.intensity=8; key.castShadow=true;
    strip.id="strip"; strip.type=render::LightType::Rectangle;
    strip.position={2.4f,1.1f,-.6f}; strip.direction={-2.4f,-1.1f,.6f};
    strip.width=.32f; strip.height=5.2f; strip.color={.71f,.86f,1}; strip.intensity=16;
    rim.id="tail-rim"; rim.direction={-.65f,.32f,-1}; rim.color={.77f,.83f,1};
    rim.intensity=2.2f; rim.castShadow=true;
    window.SetLights({key,strip,rim});
    window.SetPostProcessing(preset.postProcessing);
    preset.shadows.samples=1;
    window.SetShadows(preset.shadows);
    window.SetAntiAliasing(preset.antiAliasing);
    bool moving=false;
    render::OrbitCamera camera;
    camera.yaw = 48; camera.pitch = 32; camera.distance = 7.2f;
    window.SetCamera(camera);
    window.EnableOrbitControls();
    const bool spin = argc > 1 && std::string(argv[1]) == "--orbit";
    std::atomic_bool redraw{true};
    auto watchWindow=[](void* state,SDL_Event* event){
        if(event->type==SDL_EVENT_WINDOW_EXPOSED || event->type==SDL_EVENT_WINDOW_RESTORED ||
           event->type==SDL_EVENT_WINDOW_PIXEL_SIZE_CHANGED)
            static_cast<std::atomic_bool*>(state)->store(true);
        return true;
    };
    SDL_AddEventWatch(watchWindow,&redraw);
    auto lastCamera=window.GetCamera();
    auto lastGlow=Clock::now()-std::chrono::seconds(1);
    while(window.PollEvents()) {
        const int previousShip=selected;
        const bool* keys=SDL_GetKeyboardState(nullptr);
        for(int i=0;i<6;i++) if(keys[SDL_SCANCODE_1+i] && selected!=i){loadShip(i);selected=i;}
        for(int i=0;i<8;i++) if(keys[SDL_SCANCODE_F1+i] && selected!=6+i){loadShip(6+i);selected=6+i;}
        const bool interacting=spin || SDL_GetMouseState(nullptr,nullptr)!=0;
        const bool changedQuality=interacting!=moving;
        if(changedQuality){
            window.SetAntiAliasing(render::ProductShowcaseAntiAliasing(interacting));
            moving=interacting;
        }
        if(spin) { camera.yaw += .6f; window.SetCamera(camera); }
        const auto current=window.GetCamera();
        const bool changedView=current.yaw!=lastCamera.yaw || current.pitch!=lastCamera.pitch ||
            current.distance!=lastCamera.distance || current.target!=lastCamera.target;
        const auto now=Clock::now();
        const bool glowDue=glowPeriod>0 && (selected!=previousShip ||
            now-lastGlow>=std::chrono::milliseconds(100));
        if(!redraw.exchange(false) && !changedView && !changedQuality && selected==previousShip && !glowDue){
            std::this_thread::sleep_for(std::chrono::milliseconds(6));
            continue;
        }
        lastCamera=current;
        if(glowDue){
            lastGlow=now;
            const double seconds=std::chrono::duration<double>(Clock::now()-glowStart).count();
            for(size_t i=0;i<glowMotion.size()/4;i++){
                const float coverage=.5f+.44f*std::cos(6.28318530718*(seconds/glowPeriod-glowMotion[4*i+3]));
                for(size_t k=0;k<3;k++)glowPose.positions[3*i+k]=glowBase[3*i+k]+coverage*glowMotion[4*i+k];
            }
            window.UpdateSceneGeometry("glow-motion",glowPose);
        }
        window.DrawFrame();
    }
    SDL_RemoveEventWatch(watchWindow,&redraw);
    window.WaitIdle();
    return window.ValidationErrorCount() ? 1 : 0;
} catch(const std::exception& e) { std::cerr << e.what() << '\n'; return 1; }
